using System.Diagnostics;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Noosfera.Want;

// A per-Windows-user, limited reminder agent. It never stores the login password or session.
internal static class BackgroundReminders
{
    const string Version = "1.3.0";
    const string Origin = "https://want-tools.site";
    const string RunName = "NoosferaWANTReminders";
    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly byte[] Entropy = Encoding.UTF8.GetBytes("Noosfera.WANT.Reminders.v1");
    static readonly Regex TokenPattern = new("^[0-9a-f]{64}$", RegexOptions.CultureInvariant);
    static string Root => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Noosfera", "WANT", "Background");
    static string VolumeFile => Path.Combine(Root, "volume.txt");
    internal static int GetVolume()
    {
        try { return int.TryParse(File.ReadAllText(VolumeFile),out int value)?Math.Clamp(value,0,100):100; }
        catch { return 100; }
    }
    internal static void SetVolume(int value)
    {
        if(value<0||value>100)throw new ArgumentException("Громкость должна быть от 0 до 100.");
        Directory.CreateDirectory(Root);
        string temporary=VolumeFile+"."+Guid.NewGuid().ToString("N");
        try { File.WriteAllText(temporary,value.ToString(System.Globalization.CultureInfo.InvariantCulture));File.Move(temporary,VolumeFile,true); }
        finally { if(File.Exists(temporary))File.Delete(temporary); }
    }
    static string TokenFile => Path.Combine(Root, "token.bin");
    static string DisabledFile => Path.Combine(Root, "disabled");
    static string LauncherFile => Path.Combine(Root, "launcher.txt");
    static string AgentVersionFile => Path.Combine(Root, "version.txt");
    static string AgentExe => Path.Combine(Root, Version, "WANT.exe");

    internal static string? ReadToken()
    {
        try
        {
            if (!File.Exists(TokenFile)) return null;
            byte[] data = File.ReadAllBytes(TokenFile);
            if (data.Length > 8192) return null;
            string token = Encoding.ASCII.GetString(ProtectedData.Unprotect(data, Entropy, DataProtectionScope.CurrentUser));
            return TokenPattern.IsMatch(token) ? token : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or CryptographicException) { return null; }
    }

    static void WriteToken(string token)
    {
        if (!TokenPattern.IsMatch(token)) throw new InvalidDataException("Сервер вернул некорректный ключ уведомлений.");
        Directory.CreateDirectory(Root);
        string temporary = TokenFile + "." + Guid.NewGuid().ToString("N");
        try
        {
            File.WriteAllBytes(temporary, ProtectedData.Protect(Encoding.ASCII.GetBytes(token), Entropy, DataProtectionScope.CurrentUser));
            File.Move(temporary, TokenFile, true);
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }

    static bool IsRegistered()
    {
        using var reg = Registry.CurrentUser.OpenSubKey(RunKey);
        return ReadToken() != null && File.Exists(AgentExe) && reg?.GetValue(RunName) is string s && s == Command;
    }
    static string Command => "\"" + AgentExe + "\" --reminders";
    static bool IsCurrentVersion(){try{return File.Exists(AgentVersionFile)&&File.ReadAllText(AgentVersionFile).Trim()==Version;}catch{return false;}}
    static void RegisterAgent()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(AgentExe)!);
        string current = Environment.ProcessPath ?? Application.ExecutablePath;
        // A separate local copy keeps the foreground EXE replaceable even while reminders run.
        if (!File.Exists(AgentExe))
        {
            string temporary = AgentExe + "." + Guid.NewGuid().ToString("N");
            try { File.Copy(current, temporary); File.Move(temporary, AgentExe, false); }
            catch (IOException) when (File.Exists(AgentExe)) { }
            finally { if (File.Exists(temporary)) File.Delete(temporary); }
        }
        File.WriteAllText(LauncherFile, current);
        File.WriteAllText(AgentVersionFile, Version);
        using var reg = Registry.CurrentUser.CreateSubKey(RunKey, true) ?? throw new IOException("Windows не разрешила автозапуск уведомлений.");
        reg.SetValue(RunName, Command, RegistryValueKind.String);
        using var p = Process.Start(new ProcessStartInfo(AgentExe, "--reminders"){UseShellExecute=false, CreateNoWindow=true});
    }

    static void StopLocal(bool optOut)
    {
        Directory.CreateDirectory(Root);
        if (optOut) File.WriteAllText(DisabledFile, "1");
        if (File.Exists(TokenFile)) File.Delete(TokenFile);
        using var reg = Registry.CurrentUser.CreateSubKey(RunKey, true);
        reg?.DeleteValue(RunName, false);
    }

    static HttpRequestMessage Request(string action, string? token)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, Origin+"/api.php?route="+Uri.EscapeDataString("/api/reminders/"+action));
        req.Headers.TryAddWithoutValidation("X-WANT-Request", "1");
        req.Headers.TryAddWithoutValidation("X-WANT-Client", Version);
        req.Headers.TryAddWithoutValidation("Origin", Origin);
        req.Headers.TryAddWithoutValidation("Accept", "application/json");
        if (token != null) req.Headers.TryAddWithoutValidation("X-WANT-Notification-Token", token);
        return req;
    }
    static async Task Revoke(HttpClient http,string token)
    {
        try { using var req = Request("revoke",token); using var res = await http.SendAsync(req); }
        catch (HttpRequestException) { } catch (TaskCanceledException) { }
    }

    internal static async Task<(bool enabled,string message)> Handle(HttpClient http,string action)
    {
        if (action=="status") return (IsRegistered(), IsRegistered()?"Включены · каждые 3 часа":"Выключены");
        if (action is "logout" or "disable")
        {
            string? old=ReadToken();StopLocal(action=="disable");
            if(old!=null)await Revoke(http,old);
            return (false,"Фоновые уведомления выключены.");
        }
        if (action is not ("auto" or "enable")) throw new ArgumentException("Недопустимое действие.");
        if(action=="auto"&&File.Exists(DisabledFile)) return (false,"Выключены в настройках.");
        string? previous=ReadToken();
        using var req=Request("subscribe",previous);
        using var res=await http.SendAsync(req);
        if(!res.IsSuccessStatusCode)throw new IOException("Не удалось подключить фоновые уведомления (HTTP "+(int)res.StatusCode+").");
        using var json=JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        string token=json.RootElement.GetProperty("token").GetString()??"";
        try
        {
            WriteToken(token);RegisterAgent();
            if(File.Exists(DisabledFile))File.Delete(DisabledFile);
            return (true,"Включены · каждые 3 часа");
        }
        catch
        {
            try{StopLocal(false);}catch{}
            await Revoke(http,token);throw;
        }
    }

    internal static void SelfTest()
    {
        // Verifies the credential is tied to this Windows user and is not stored as plaintext.
        byte[] source=Encoding.ASCII.GetBytes(new string('a',64));
        byte[] encrypted=ProtectedData.Protect(source,Entropy,DataProtectionScope.CurrentUser);
        if(source.SequenceEqual(encrypted)||!source.SequenceEqual(ProtectedData.Unprotect(encrypted,Entropy,DataProtectionScope.CurrentUser)))
            throw new InvalidOperationException("DPAPI check failed");
        using var json=JsonDocument.Parse("""[{"name":"Машины","overdue":1,"warning":2},{"name":"Дома","overdue":0,"warning":3}]""");
        var summary=Summarize(json.RootElement);
        if(!summary.overdue||!summary.warning||!summary.message.Contains("Машины")||!summary.message.Contains("Дома"))throw new InvalidOperationException("Reminder summary mismatch");
    }

    static (string message,bool overdue,bool warning) Summarize(JsonElement items)
    {
        var lines=new List<string>();bool red=false,yellow=false;
        if(items.ValueKind!=JsonValueKind.Array)return ("",false,false);
        foreach(var item in items.EnumerateArray())
        {
            string name=item.GetProperty("name").GetString()??"";
            int overdue=item.GetProperty("overdue").GetInt32(), warning=item.GetProperty("warning").GetInt32();
            if(overdue<1&&warning<1)continue;
            red|=overdue>0;yellow|=warning>0;
            lines.Add(name+": "+string.Join(", ",new[]{overdue>0?overdue+" просрочено":"",warning>0?warning+" истекает":""}.Where(x=>x!="")));
        }
        return (string.Join("\n",lines),red,yellow);
    }

    internal static void Run()
    {
        string sid=WindowsIdentity.GetCurrent().User?.Value??Environment.UserName;
        using var mutex=new Mutex(false,@"Local\Noosfera.WANT.Reminders."+Version+"."+sid);
        bool acquired=false;
        try{try{acquired=mutex.WaitOne(0);}catch(AbandonedMutexException){acquired=true;}if(!acquired||ReadToken()==null)return;using var agent=new Agent();Application.Run(agent);}
        finally{if(acquired)mutex.ReleaseMutex();}
    }

    sealed class Agent : ApplicationContext
    {
        readonly HttpClient http=new(ServerCertificateTrust.CreateHandler()){Timeout=TimeSpan.FromSeconds(25),MaxResponseContentBufferSize=262144};
        readonly NotifyIcon tray=new(){Text="WANT — фоновые уведомления",Visible=true};
        readonly System.Windows.Forms.Timer timer=new(){Interval=1000};
        readonly ContextMenuStrip menu=new();
        bool busy,stopped;
        internal Agent()
        {
            tray.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath)??SystemIcons.Application;
            menu.Items.Add("Открыть WANT",null,(_,_)=>OpenMain());
            menu.Items.Add("Остановить уведомления",null,(_,_)=>Disable());
            var soundMenu=new ToolStripMenuItem("Громкость");
            foreach(int value in new[]{0,25,50,75,100})
            {
                var item=new ToolStripMenuItem(value==0?"Без звука":value+"%"){Tag=value};
                item.Click+=(_,_)=>{try{SetVolume(value);}catch{}};
                soundMenu.DropDownItems.Add(item);
            }
            soundMenu.DropDownOpening+=(_,_)=>{foreach(ToolStripMenuItem item in soundMenu.DropDownItems)item.Checked=(int)item.Tag! == GetVolume();};
            menu.Items.Add(soundMenu);
            tray.ContextMenuStrip=menu;tray.DoubleClick+=(_,_)=>OpenMain();tray.BalloonTipClicked+=(_,_)=>OpenMain();
            timer.Tick+=async (_,_)=>{timer.Interval=60000;await Check();};timer.Start();
        }
        void OpenMain()
        {
            try{string path=File.Exists(LauncherFile)?File.ReadAllText(LauncherFile).Trim():"";if(!File.Exists(path))path=Application.ExecutablePath;using var p=Process.Start(new ProcessStartInfo(path){UseShellExecute=true});}catch{}
        }
        async void Disable()
        {
            if(stopped)return;stopped=true;timer.Stop();string? token=ReadToken();try{StopLocal(true);if(token!=null)await Revoke(http,token);}catch{}ExitThread();
        }
        async Task Check()
        {
            if(busy||stopped)return;
            string? token=ReadToken();
            if(token==null||File.Exists(DisabledFile)||!IsCurrentVersion()){ExitThread();return;}
            busy=true;
            try
            {
                using var req=Request("poll",token);using var res=await http.SendAsync(req);
                if(stopped||ReadToken()!=token)return; // logout/re-auth occurred during request
                if(res.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden){StopLocal(false);ExitThread();return;}
                if(!res.IsSuccessStatusCode)return;
                using var json=JsonDocument.Parse(await res.Content.ReadAsStringAsync());
                var (message,red,yellow)=Summarize(json.RootElement.GetProperty("items"));
                if(message.Length==0)return;
                string title=red?(yellow?"WANT — просрочки и истекающие лоты":"WANT — просроченные лоты"):"WANT — скоро истекает срок";
                tray.ShowBalloonTip(15000,title,message+"\nПроверьте реестр.",red?ToolTipIcon.Error:ToolTipIcon.Warning);
                _=Task.Run(()=>PlaySounds(red,yellow));
            }
            catch (Exception) { /* Network/server failure: retry next minute, never show stale data. */ }
            finally{busy=false;}
        }
        protected override void ExitThreadCore(){stopped=true;timer.Stop();tray.Visible=false;base.ExitThreadCore();}
        protected override void Dispose(bool disposing){if(disposing){timer.Dispose();tray.Dispose();menu.Dispose();http.Dispose();}base.Dispose(disposing);}
    }

    [DllImport("winmm.dll",CharSet=CharSet.Unicode)]
    static extern uint mciSendString(string command,StringBuilder? result,int size,IntPtr callback);
    static void PlaySounds(bool overdue,bool warning)
    {
        foreach(string name in new[]{overdue?"overdue-alert.mp3":"",warning?"warning-alert.mp3":""}.Where(x=>x!=""))
        {
            if(GetVolume()==0||File.Exists(DisabledFile))return;
            string alias="want_"+Guid.NewGuid().ToString("N"),dest=Path.Combine(Root,Version,name);
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                if(!File.Exists(dest))
                {
                    using var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("WANT.Assets.assets-121."+name);
                    if(stream==null)continue;using var file=File.Create(dest);stream.CopyTo(file);
                }
                if(mciSendString("open \""+dest+"\" type mpegvideo alias "+alias,null,0,IntPtr.Zero)!=0)continue;
                int volume=GetVolume();
                if(volume==0)continue;
                if(mciSendString("setaudio "+alias+" volume to "+(volume*10),null,0,IntPtr.Zero)!=0&&volume!=100)continue;
                if(mciSendString("play "+alias,null,0,IntPtr.Zero)!=0)continue;
                var mode=new StringBuilder(32);
                for(int i=0;i<600;i++){
                    if(File.Exists(DisabledFile)||ReadToken()==null||!IsCurrentVersion())break;
                    int current=GetVolume();if(current!=volume){volume=current;if(mciSendString("setaudio "+alias+" volume to "+(volume*10),null,0,IntPtr.Zero)!=0&&volume!=100)break;}
                    mode.Clear();if(mciSendString("status "+alias+" mode",mode,mode.Capacity,IntPtr.Zero)!=0||mode.ToString()!="playing")break;
                    Thread.Sleep(100);
                }
            }
            catch{}finally{mciSendString("close "+alias,null,0,IntPtr.Zero);}
        }
    }
}
