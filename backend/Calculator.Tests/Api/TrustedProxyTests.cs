using System.Net;
using System.Text;

namespace Calculator.Tests.Api;

public sealed class TrustedProxyTests : IDisposable
{
    private readonly ApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private async Task<int> ForgotPasswordAsync(string connectionIp, string forwardedFor)
    {
        var context = await _factory.Server.SendAsync(http =>
        {
            http.Connection.RemoteIpAddress = IPAddress.Parse(connectionIp);
            http.Request.Method = "POST";
            http.Request.Path = "/api/auth/forgot-password";
            http.Request.Headers["X-Forwarded-For"] = forwardedFor;
            http.Request.ContentType = "application/json";
            http.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes("""{"email":"nobody@example.com"}"""));
        });
        return context.Response.StatusCode;
    }

    [Theory]
    [InlineData("127.0.0.1", StatusOk)] // trusted proxy: every client has its own limit
    [InlineData("203.0.113.9", StatusTooManyRequests)] // unknown sender: the header cannot dodge the limit
    public async Task RateLimit_UsesTheForwardedIpOnlyFromATrustedProxy(string connectionIp, int otherClientStatus)
    {
        for (var i = 0; i < 5; i++)
        {
            Assert.Equal(StatusOk, await ForgotPasswordAsync(connectionIp, "198.51.100.1"));
        }

        Assert.Equal(StatusTooManyRequests, await ForgotPasswordAsync(connectionIp, "198.51.100.1"));
        Assert.Equal(otherClientStatus, await ForgotPasswordAsync(connectionIp, "198.51.100.2"));
    }

    private const int StatusOk = (int)HttpStatusCode.OK;
    private const int StatusTooManyRequests = (int)HttpStatusCode.TooManyRequests;
}
