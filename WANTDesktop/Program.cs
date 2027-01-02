using System.Net;
using System.Net.Http;
using System.Net.Security;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Noosfera.Want;

internal static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        if (args.Contains("--self-test"))
        {
            // Build-time smoke check: all local UI resources and host/API validation.
            try
            {
                MainWindow.ValidateEmbeddedAssets();
                int verify = Array.IndexOf(args, "--verify-ui");
                if (verify >= 0 && verify+1 >= args.Length) throw new ArgumentException("Missing source directory");
                MainWindow.SelfTestUiExtraction(verify >= 0 ? args[verify+1] : null);
                ServerCertificateTrust.SelfTest();
                BackgroundReminders.SelfTest();
                SessionStore.SelfTest();
                if (MainWindow.ApiAddress("/api/me") != "api.php?route=%2Fapi%2Fme")
                    throw new InvalidOperationException("API URL mismatch");
                if (MainWindow.ApiAddress("/api/records?category=houses&house_type=rublevka") != "api.php?route=%2Fapi%2Frecords&category=houses&house_type=rublevka")
                    throw new InvalidOperationException("House API query mismatch");
                if (MainWindow.ApiAddress("/api/users/42/avatar") != "api.php?route=%2Fapi%2Fusers%2F42%2Favatar")
                    throw new InvalidOperationException("Managed avatar route rejected.");
                if (MainWindow.ApiAddress("/api/roles") != "api.php?route=%2Fapi%2Froles") throw new InvalidOperationException("Role API rejected.");
                try { MainWindow.ApiAddress("https://example.com/"); throw new InvalidOperationException("Bad URL accepted"); }
                catch (ArgumentException) { }
                Environment.ExitCode = 0;
            }
            catch (Exception ex) { try { File.WriteAllText(Path.Combine(Path.GetTempPath(), "WANT-self-test-error.txt"), ex.ToString()); } catch {} Environment.ExitCode = 1; }
            return;
        }
        if (args.Contains("--connection-test"))
        {
            // Diagnostics on a fresh Windows runner, no account or password.
            string report = Path.Combine(Path.GetTempPath(), "WANT-connection-test.txt");
            try
            {
                using var client = new HttpClient(ServerCertificateTrust.CreateHandler()) { Timeout = TimeSpan.FromSeconds(20) };
                using var res = client.GetAsync("https://want-tools.site/api.php?route=%2Fapi%2Fhealth").GetAwaiter().GetResult();
                string version = "unknown";
                try
                {
                    using var data = JsonDocument.Parse(res.Content.ReadAsStringAsync().GetAwaiter().GetResult());
                    if (data.RootElement.TryGetProperty("version", out var v)) version = v.GetString() ?? "unknown";
                }
                catch (JsonException) { }
                File.WriteAllText(report, "HTTPS connected; HTTP " + (int)res.StatusCode + "; API version " + version);
                Environment.ExitCode = res.IsSuccessStatusCode ? 0 : 1;
            }
            catch (Exception ex)
            {
                File.WriteAllText(report, "Endpoint unavailable: " + ex.GetType().Name + (ex is HttpRequestException hre ? " / " + hre.HttpRequestError : ""));
                Environment.ExitCode = 1;
            }
            return;
        }
        if(args.Contains("--reminders")){BackgroundReminders.Run();return;}
        Application.Run(new MainWindow());
    }
}

internal sealed class MainWindow : Form
{
    const string Origin = "https://want-tools.site";
    const string LocalOrigin = "https://want-1300.internal";
    static readonly Regex Route = new(@"^/api/(?:me|health|login|register|logout|password|avatar|audit|roles|users(?:/[1-9][0-9]{0,17}(?:/avatar)?)?|records(?:/[1-9][0-9]{0,17}(?:/receipt)?)?)$", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    // The resource manifest is the single source of truth for the local UI.
    const string AssetPrefix = "WANT.Assets.assets-121.";
    static readonly string[] RequiredAssets = { "index.html", "assets-121/app.css", "assets-121/app.js", "assets-121/custom-settings.webp", "assets-121/custom-sound.webp" };
    static string[] EmbeddedAssetPaths()
    {
        var names = Assembly.GetExecutingAssembly().GetManifestResourceNames();
        var paths = new List<string> { "index.html" };
        foreach (var resource in names.Where(name => name.StartsWith(AssetPrefix, StringComparison.Ordinal)))
        {
            string file = resource[AssetPrefix.Length..];
            // Only direct, valid filenames are extracted, never a relative path.
            if (file.EndsWith(".b64", StringComparison.OrdinalIgnoreCase)) continue;
            if (!Regex.IsMatch(file, @"^[A-Za-z0-9][A-Za-z0-9._-]*\.[A-Za-z0-9]+$") || file.Contains(".."))
                throw new InvalidDataException("Invalid asset filename: " + file);
            paths.Add("assets-121/" + file);
        }
        foreach (var required in RequiredAssets)
            if (!paths.Contains(required, StringComparer.Ordinal))
                throw new InvalidDataException("Required UI asset missing: " + required);
        return paths.ToArray();
    }
    readonly WebView2 view = new() { Dock = DockStyle.Fill };
    readonly CookieContainer cookies = new();
    readonly HttpClient http;
    readonly Label loading = new() { Dock = DockStyle.Fill, Text = "WANT\nЗагрузка рабочего интерфейса…", TextAlign = ContentAlignment.MiddleCenter, Font = new Font("Arial", 15), ForeColor = Color.Gainsboro, BackColor = Color.FromArgb(20, 22, 24) };
    bool saving;
    readonly SemaphoreSlim reminderGate = new(1,1);
    bool closed;

    public MainWindow()
    {
        SessionStore.Restore(cookies);
        http = new HttpClient(ServerCertificateTrust.CreateHandler(cookies)){BaseAddress=new Uri(Origin+"/"),Timeout=TimeSpan.FromSeconds(55),MaxResponseContentBufferSize=20*1024*1024};
        Text = "WANT 1.3.0 — Noosfera Tool";
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(920, 640);
        Size = new Size(1450, 900);
        BackColor = Color.FromArgb(20, 22, 24);
        AutoScaleMode = AutoScaleMode.Dpi;
        var ico = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        if (ico != null) Icon = ico;
        Controls.Add(loading);
        Shown += async (_, _) => await Initialize();
        FormClosed += (_, _) => { closed = true; http.Dispose(); view.Dispose(); };
    }

    static string ResourceName(string path) => "WANT.Assets." + path.Replace('/', '.');
    public static void ValidateEmbeddedAssets()
    {
        var asm = Assembly.GetExecutingAssembly();
        foreach (var path in EmbeddedAssetPaths())
        {
            using var stream = asm.GetManifestResourceStream(ResourceName(path)) ?? throw new InvalidDataException("Missing " + path);
            if (stream.Length == 0) throw new InvalidDataException("Empty " + path);
        }
    }

    static void ExtractEmbeddedAssets(string directory)
    {
        Directory.CreateDirectory(directory);
        var asm = Assembly.GetExecutingAssembly();
        foreach (var path in EmbeddedAssetPaths())
        {
            string dest = Path.Combine(directory, path.Replace('/', Path.DirectorySeparatorChar));
            Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
            using var input = asm.GetManifestResourceStream(ResourceName(path)) ?? throw new InvalidDataException("Missing " + path);
            using var output = File.Create(dest);
            input.CopyTo(output);
        }
    }

    public static void SelfTestUiExtraction(string? sourceDirectory)
    {
        string temp = Path.Combine(Path.GetTempPath(), "WANT-ui-test-" + Guid.NewGuid().ToString("N"));
        try
        {
            // Exercise the same extraction path used by the production WebView.
            ExtractEmbeddedAssets(temp);
            foreach (var required in RequiredAssets)
                if (!File.Exists(Path.Combine(temp, required)) || new FileInfo(Path.Combine(temp, required)).Length == 0)
                    throw new InvalidDataException("UI extraction failed: " + required);
            if (sourceDirectory != null)
            {
                // In CI, every original resource must exist on disk with byte-for-byte identical content.
                var expected = Directory.EnumerateFiles(sourceDirectory, "*", SearchOption.AllDirectories)
                    .Where(file => !file.EndsWith(".b64", StringComparison.OrdinalIgnoreCase))
                    .Select(file => Path.GetRelativePath(sourceDirectory, file))
                    .OrderBy(file => file, StringComparer.Ordinal).ToArray();
                var actual = Directory.EnumerateFiles(temp, "*", SearchOption.AllDirectories)
                    .Select(file => Path.GetRelativePath(temp, file))
                    .OrderBy(file => file, StringComparer.Ordinal).ToArray();
                if (!expected.SequenceEqual(actual, StringComparer.Ordinal))
                    throw new InvalidDataException("UI source and extracted file lists differ.");
                foreach (var path in expected)
                    if (!File.ReadAllBytes(Path.Combine(sourceDirectory, path)).SequenceEqual(File.ReadAllBytes(Path.Combine(temp, path))))
                        throw new InvalidDataException("UI extraction changed bytes: " + path);
            }
        }
        finally { if (Directory.Exists(temp)) Directory.Delete(temp, true); }
    }

    async Task Initialize()
    {
        try
        {
            ValidateEmbeddedAssets();
            string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Noosfera", "WANT");
            string ui = Path.Combine(root, "ui-1.3.0");
            ExtractEmbeddedAssets(ui);
            var runtime = await CoreWebView2Environment.CreateAsync(null, Path.Combine(root, "WebView2"), new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required"));
            if (closed) return;
            Controls.Add(view);
            await view.EnsureCoreWebView2Async(runtime);
            if (closed) return;
            var web = view.CoreWebView2;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.IsWebMessageEnabled = true;
            web.SetVirtualHostNameToFolderMapping("want-1300.internal", ui, CoreWebView2HostResourceAccessKind.DenyCors);
            web.NavigationStarting += (_, e) =>
            {
                if (!AllowedLocal(e.Uri)) e.Cancel = true;
            };
            web.NewWindowRequested += (_, e) => { e.Handled = true; };
            web.PermissionRequested += (_, e) => { e.State = CoreWebView2PermissionState.Deny; };
            web.WebMessageReceived += OnMessage;
            web.NavigationCompleted += (_, e) =>
            {
                if (!e.IsSuccess)
                {
                    if (!closed) MessageBox.Show(this, "Не удалось открыть встроенный интерфейс WANT.", "WANT", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                else { loading.Hide(); view.BringToFront(); }
            };
            web.Navigate(LocalOrigin + "/index.html");
        }
        catch (Exception ex)
        {
            loading.Text = "WANT\nНе удалось инициализировать рабочее окно.";
            MessageBox.Show(this, "Для WANT требуется Microsoft Edge WebView2 Runtime. Проверьте его установку.\n\n" + ex.Message, "WANT", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static bool AllowedLocal(string value)
    {
        return Uri.TryCreate(value, UriKind.Absolute, out var u) &&
               u.Scheme == "https" && u.Host == "want-1300.internal" && u.IsDefaultPort && u.UserInfo.Length == 0 &&
               u.AbsolutePath == "/index.html" && u.Query.Length == 0;
    }

    public static string ApiAddress(string path)
    {
        if (path.Length > 4096) throw new ArgumentException("Слишком длинный запрос.");
        var parts = path.Split('?', 2);
        if (!Route.IsMatch(parts[0])) throw new ArgumentException("Недопустимый маршрут API.");
        string query = parts.Length == 2 ? parts[1] : "";
        if (query.IndexOfAny(new[] {'\r','\n','#'}) >= 0) throw new ArgumentException("Недопустимый запрос.");
        // Only known list parameters are accepted. This forbids duplicate route parameters.
        if (query != "")
        {
            var allowed = new HashSet<string>(StringComparer.Ordinal) { "category", "subject", "house_type", "case_type", "q", "page" };
            var seen = new HashSet<string>(StringComparer.Ordinal);
            foreach (string pair in query.Split('&'))
            {
                string key = Uri.UnescapeDataString(pair.Split('=', 2)[0]);
                if (!allowed.Contains(key) || !seen.Add(key)) throw new ArgumentException("Недопустимый параметр API.");
            }
        }
        return "api.php?route=" + Uri.EscapeDataString(parts[0]) + (query.Length > 0 ? "&" + query : "");
    }

    void Reply(object payload)
    {
        if (!closed && view.CoreWebView2 != null)
            view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(payload));
    }

    async void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (closed || !AllowedLocal(e.Source)) return;
        long id = 0;
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var req = doc.RootElement;
            id = req.GetProperty("id").GetInt64();
            if (id < 1) return;
            string type = req.GetProperty("type").GetString() ?? "";
            if (type == "api")
            {
                string path = req.GetProperty("path").GetString() ?? "";
                string method = req.GetProperty("method").GetString() ?? "";
                if (method is not ("GET" or "POST" or "PUT" or "DELETE"))
                    throw new ArgumentException("Неизвестный метод запроса.");
                string address = ApiAddress(path);
                using var message = new HttpRequestMessage(new HttpMethod(method), address);
                message.Headers.TryAddWithoutValidation("X-WANT-Request", "1");
                message.Headers.TryAddWithoutValidation("X-WANT-Client", "1.3.0");
                message.Headers.TryAddWithoutValidation("Origin", Origin);
                message.Headers.TryAddWithoutValidation("Accept", "application/json");
                if (req.TryGetProperty("body", out var body) && body.ValueKind != JsonValueKind.Null)
                {
                    if (method == "GET") throw new ArgumentException("GET не принимает тело запроса.");
                    string json = body.GetRawText();
                    if (Encoding.UTF8.GetByteCount(json) > 14680064) throw new ArgumentException("Чек или запрос слишком большой.");
                    message.Content = new StringContent(json, Encoding.UTF8, "application/json");
                }
                using var result = await http.SendAsync(message);
                if(result.StatusCode==HttpStatusCode.Unauthorized && path!="/api/login" && path!="/api/register")SessionStore.Clear(cookies);
                if(result.IsSuccessStatusCode && path=="/api/logout")SessionStore.Clear(cookies);
                if(result.IsSuccessStatusCode && path=="/api/login" && !SessionStore.Save(cookies))
                    MessageBox.Show(this,"Вход выполнен, но Windows не смогла сохранить сессию. После закрытия потребуется повторный вход.","WANT",MessageBoxButtons.OK,MessageBoxIcon.Warning);
                var raw = await result.Content.ReadAsStringAsync();
                if ((int)result.StatusCode is >= 300 and < 400) throw new InvalidOperationException("HTTP " + (int)result.StatusCode + ": API перенаправляет запрос. Уберите переадресацию домена и проверьте корневую папку.");
                try
                {
                    using var response = JsonDocument.Parse(raw);
                    Reply(new { id, status = (int)result.StatusCode, data = response.RootElement.Clone() });
                }
                catch (JsonException)
                {
                    Reply(new { id, error = "HTTP " + (int)result.StatusCode + ": API вернул не JSON. Проверьте PHP, корень сайта и наличие полного комплекта WANT.", status = (int)result.StatusCode });
                }
            }
            else if (type == "volume")
            {
                string action = req.GetProperty("action").GetString() ?? "";
                if(action=="set") BackgroundReminders.SetVolume(req.GetProperty("volume").GetInt32());
                else if(action!="get") throw new ArgumentException("Недопустимое действие.");
                Reply(new { id, volume=BackgroundReminders.GetVolume() });
            }
            else if (type == "background")
            {
                string action = req.GetProperty("action").GetString() ?? "";
                await reminderGate.WaitAsync();
                try
                {
                    var r = await BackgroundReminders.Handle(http,action);
                    Reply(new { id, enabled=r.enabled, message=r.message });
                }
                finally { reminderGate.Release(); }
            }
            else if (type == "receipt")
            {
                if (saving) throw new InvalidOperationException("Уже открыто окно сохранения чека.");
                long record = req.GetProperty("recordId").GetInt64();
                if (record < 1 || record > 999999999999999999) throw new ArgumentException("Некорректный номер записи.");
                saving = true;
                try
                {
                    using var message = new HttpRequestMessage(HttpMethod.Get, ApiAddress($"/api/records/{record}/receipt"));
                    message.Headers.TryAddWithoutValidation("X-WANT-Request", "1");
                message.Headers.TryAddWithoutValidation("X-WANT-Client", "1.3.0");
                    using var result = await http.SendAsync(message);
                    if (!result.IsSuccessStatusCode)
                    {
                        if(result.StatusCode==HttpStatusCode.Unauthorized)SessionStore.Clear(cookies);
                        var body = await result.Content.ReadAsStringAsync();
                        try { using var err = JsonDocument.Parse(body); Reply(new { id, error = err.RootElement.GetProperty("error").GetString(), status = (int)result.StatusCode }); }
                        catch { Reply(new { id, error = "Не удалось получить чек.", status = (int)result.StatusCode }); }
                        return;
                    }
                    var mime = result.Content.Headers.ContentType?.MediaType;
                    string extension = mime switch { "application/pdf" => ".pdf", "image/png" => ".png", "image/jpeg" => ".jpg", _ => throw new InvalidDataException("Неизвестный формат чека.") };
                    var bytes = await result.Content.ReadAsByteArrayAsync();
                    if (bytes.Length == 0 || bytes.Length > 10485760) throw new InvalidDataException("Некорректный размер чека.");
                    string filename = result.Content.Headers.ContentDisposition?.FileNameStar ?? result.Content.Headers.ContentDisposition?.FileName ?? ("check-" + record + extension);
                    filename = Path.GetFileName(filename.Trim('"'));
                    foreach (char ch in Path.GetInvalidFileNameChars()) filename = filename.Replace(ch, '_');
                    if (string.IsNullOrWhiteSpace(filename)) filename = "check-" + record + extension;
                    using var save = new SaveFileDialog { FileName = filename, DefaultExt = extension.TrimStart('.'), Filter = "Чек (*" + extension + ")|*" + extension, AddExtension = true, OverwritePrompt = true };
                    if (save.ShowDialog(this) == DialogResult.OK) await File.WriteAllBytesAsync(save.FileName, bytes);
                    Reply(new { id, status = 200, data = new { ok = true } });
                }
                finally { saving = false; }
            }
            else throw new ArgumentException("Недопустимое действие.");
        }
        catch (HttpRequestException ex)
        {
            string reason = ex.HttpRequestError switch
            {
                HttpRequestError.NameResolutionError => "DNS: адрес want-tools.site не найден. Проверьте домен и DNS-записи.",
                HttpRequestError.SecureConnectionError => "TLS: не удалось установить защищённое соединение с want-tools.site. Если сертификат хостинга менялся, проверьте сохранённый отпечаток в %LOCALAPPDATA%\\Noosfera\\WANT\\want-tools.site.cert.sha256.",
                HttpRequestError.ConnectionError => "Подключение к want-tools.site:443 не установлено. Проверьте доступность хостинга и HTTPS.",
                HttpRequestError.ProxyTunnelError => "Прокси не пропускает подключение к серверу. Проверьте VPN и настройки прокси.",
                _ => "Ошибка связи с want-tools.site (" + ex.HttpRequestError + "). Проверьте доступность HTTPS."
            };
            Reply(new { id, error = reason, status = 0 });
        }
        catch (TaskCanceledException)
        {
            Reply(new { id, error = "Сервер не ответил вовремя.", status = 0 });
        }
        catch (Exception ex)
        {
            Reply(new { id, error = ex is ArgumentException or InvalidOperationException or InvalidDataException ? ex.Message : "Не удалось выполнить запрос.", status = 0 });
        }
    }
}
