using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Noosfera.Want;

// A bearer cookie is stored only under the current Windows user's DPAPI key.
// Its original expiration is never prolonged by launching or closing the app.
internal static class SessionStore
{
    internal static readonly Uri Origin = new("https://want-tools.site/");
    const string Name = "want_session_v11";
    static readonly byte[] Entropy = Encoding.UTF8.GetBytes("Noosfera.WANT.session.v1");
    static string DefaultPath => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Noosfera","WANT","session.bin");
    sealed record SavedSession(string Token,long ExpiresUnix);

    static bool Valid(string? token) => token != null && Regex.IsMatch(token,@"\A[0-9a-f]{64}\z",RegexOptions.CultureInvariant);
    static Cookie? Current(CookieContainer cookies) => cookies.GetCookies(Origin)[Name];

    internal static bool Save(CookieContainer cookies,string? path=null)
    {
        path ??= DefaultPath;
        string? temp=null;
        try
        {
            var c=Current(cookies);
            if(c==null || !Valid(c.Value) || c.Expired || c.Expires==DateTime.MinValue) return false;
            long expiry=new DateTimeOffset(c.Expires.ToUniversalTime()).ToUnixTimeSeconds();
            if(expiry<=DateTimeOffset.UtcNow.ToUnixTimeSeconds())return false;
            var raw=JsonSerializer.SerializeToUtf8Bytes(new SavedSession(c.Value,expiry));
            byte[] encrypted;
            try { encrypted=ProtectedData.Protect(raw,Entropy,DataProtectionScope.CurrentUser); }
            finally { CryptographicOperations.ZeroMemory(raw); }
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
            File.WriteAllBytes(temp,encrypted);
            File.Move(temp,path,true);
            return true;
        }
        catch {return false;}
        finally {if(temp!=null)try{File.Delete(temp);}catch{}}
    }

    internal static bool Restore(CookieContainer cookies,string? path=null)
    {
        path ??= DefaultPath;
        if(!File.Exists(path))return false;
        try
        {
            if(new FileInfo(path).Length>4096)throw new InvalidDataException();
            byte[] raw=ProtectedData.Unprotect(File.ReadAllBytes(path),Entropy,DataProtectionScope.CurrentUser);
            SavedSession? saved;
            try {saved=JsonSerializer.Deserialize<SavedSession>(raw);}
            finally {CryptographicOperations.ZeroMemory(raw);}
            if(saved==null || !Valid(saved.Token) || saved.ExpiresUnix<=DateTimeOffset.UtcNow.ToUnixTimeSeconds())throw new InvalidDataException();
            cookies.Add(Origin,new Cookie(Name,saved.Token,"/"){Secure=true,HttpOnly=true,Expires=DateTimeOffset.FromUnixTimeSeconds(saved.ExpiresUnix).UtcDateTime});
            return true;
        }
        catch {Clear(cookies,path);return false;}
    }

    internal static void Clear(CookieContainer cookies,string? path=null)
    {
        path ??= DefaultPath;
        var c=Current(cookies);if(c!=null)c.Expired=true;
        cookies.Add(Origin,new Cookie(Name,"","/"){Secure=true,HttpOnly=true,Expires=DateTime.UtcNow.AddDays(-1)});
        try{File.Delete(path);}catch{}
    }

    internal static void SelfTest()
    {
        string dir=Path.Combine(Path.GetTempPath(),"want-session-test-"+Guid.NewGuid().ToString("N"));
        string path=Path.Combine(dir,"session.bin");
        string token=new string('a',64);
        try
        {
            var original=new CookieContainer();
            DateTime expires=DateTime.UtcNow.AddHours(12);
            original.Add(Origin,new Cookie(Name,token,"/"){Secure=true,HttpOnly=true,Expires=expires});
            if(!Save(original,path)||Encoding.UTF8.GetString(File.ReadAllBytes(path)).Contains(token))throw new InvalidOperationException("Session not encrypted");
            var restored=new CookieContainer();
            if(!Restore(restored,path)||Current(restored)?.Value!=token||Math.Abs((Current(restored)!.Expires.ToUniversalTime()-expires).TotalSeconds)>2)throw new InvalidOperationException("Session restore failed");
            if(restored.GetCookies(new Uri("http://want-tools.site/"))[Name]!=null||restored.GetCookies(new Uri("https://example.com/"))[Name]!=null)throw new InvalidOperationException("Cookie escaped origin");
            Clear(restored,path);
            if(File.Exists(path)||Current(restored)!=null)throw new InvalidOperationException("Session clear failed");
            File.WriteAllBytes(path,ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(new SavedSession(token,DateTimeOffset.UtcNow.AddSeconds(-1).ToUnixTimeSeconds())),Entropy,DataProtectionScope.CurrentUser));
            if(Restore(restored,path)||File.Exists(path))throw new InvalidOperationException("Expired session restored");
        }
        finally {if(Directory.Exists(dir))Directory.Delete(dir,true);}
    }
}
