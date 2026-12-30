using System.Net;
using System.Net.Http;
using System.Net.Security;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;

namespace Noosfera.Want;

// Compatibility for this one fixed, privately administered HTTPS endpoint.
// CA-valid certificates pass normally. The first untrusted certificate is
// remembered by SHA-256, with no global certificate-validation change.
internal static class ServerCertificateTrust
{
    internal const string Host = "want-tools.site";
    private static readonly object PinLock = new();
    private static string PinFile => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Noosfera", "WANT", "want-tools.site.cert.sha256");

    internal static HttpClientHandler CreateHandler(CookieContainer? cookies=null) => new()
    {
        UseCookies = true,
        CookieContainer = cookies??new CookieContainer(),
        AllowAutoRedirect = false,
        AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate,
        ServerCertificateCustomValidationCallback = (request, cert, _, errors) =>
            Accept(request.RequestUri, cert, errors, PinFile)
    };

    internal static bool Accept(Uri? uri, X509Certificate2? cert, SslPolicyErrors errors, string pinFile)
    {
        if (uri == null || uri.Scheme != Uri.UriSchemeHttps ||
            !string.Equals(uri.Host, Host, StringComparison.OrdinalIgnoreCase) ||
            !uri.IsDefaultPort || uri.UserInfo.Length != 0 || cert == null)
            return false;

        // A normally trusted certificate is always acceptable; allow ordinary renewal.
        if (errors == SslPolicyErrors.None) return true;
        if ((errors & SslPolicyErrors.RemoteCertificateNotAvailable) != 0)
            return false;

        // This fixed endpoint is the only one eligible for trust-on-first-use.
        // Never allow a different untrusted certificate once a pin is saved.
        string fingerprint = Convert.ToHexString(SHA256.HashData(cert.RawData));
        lock (PinLock)
        {
            try
            {
                if (File.Exists(pinFile))
                {
                    string stored = File.ReadAllText(pinFile).Trim();
                    if (stored.Length != 64) return false;
                    return CryptographicOperations.FixedTimeEquals(
                        Convert.FromHexString(stored), Convert.FromHexString(fingerprint));
                }
                Directory.CreateDirectory(Path.GetDirectoryName(pinFile)!);
                // CreateNew avoids overwriting a pin established by another process.
                using var output = new FileStream(pinFile, FileMode.CreateNew, FileAccess.Write, FileShare.None);
                byte[] bytes = Encoding.ASCII.GetBytes(fingerprint + "\n");
                output.Write(bytes);
                output.Flush(true);
                return true;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or FormatException or CryptographicException)
            {
                return false;
            }
        }
    }

    internal static void SelfTest()
    {
        using var keyA = RSA.Create(2048);
        using var keyB = RSA.Create(2048);
        var reqA = new CertificateRequest("CN=" + Host, keyA, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        var reqB = new CertificateRequest("CN=" + Host, keyB, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        using var a = reqA.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1),DateTimeOffset.UtcNow.AddDays(1));
        using var b = reqB.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1),DateTimeOffset.UtcNow.AddDays(1));
        var origin = new Uri("https://" + Host + "/api.php");
        var other = new Uri("https://example.com/api.php");
        var plaintext = new Uri("http://" + Host + "/api.php");
        var invalid = SslPolicyErrors.RemoteCertificateChainErrors | SslPolicyErrors.RemoteCertificateNameMismatch;
        string folder = Path.Combine(Path.GetTempPath(), "want-pin-test-" + Guid.NewGuid().ToString("N"));
        string pin = Path.Combine(folder,"test.sha256");
        try
        {
            if (Accept(other,a,invalid,pin) || Accept(plaintext,a,invalid,pin) || Accept(origin,null,SslPolicyErrors.RemoteCertificateNotAvailable,pin))
                throw new InvalidOperationException("Unsafe endpoint accepted");
            if (File.Exists(pin)) throw new InvalidOperationException("Pin created for wrong endpoint");
            if (!Accept(origin,a,invalid,pin) || !File.Exists(pin) || !Accept(origin,a,invalid,pin))
                throw new InvalidOperationException("Pinned certificate not accepted");
            if (Accept(origin,b,invalid,pin)) throw new InvalidOperationException("Changed certificate accepted");
            if (!Accept(origin,b,SslPolicyErrors.None,pin)) throw new InvalidOperationException("Valid certificate not accepted");
            File.WriteAllText(pin,"broken");
            if (Accept(origin,a,invalid,pin)) throw new InvalidOperationException("Corrupted pin accepted");
        }
        finally { if (Directory.Exists(folder)) Directory.Delete(folder,true); }
    }
}
