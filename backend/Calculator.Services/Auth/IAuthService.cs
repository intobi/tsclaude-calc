using Calculator.Services.Models;

namespace Calculator.Services.Auth;

public interface IAuthService
{
    /// <returns>The issued token, or <c>null</c> when the credentials are invalid.</returns>
    Task<AuthResult?> LoginAsync(string email, string password, CancellationToken cancellationToken = default);

    /// <summary>Checks that a signed-in user still exists and has not reset the password since the token was issued.</summary>
    /// <param name="userId">The user id from the token.</param>
    /// <param name="securityStamp">The token's <see cref="AuthClaimTypes.SecurityStamp"/> claim.</param>
    Task<bool> IsSessionValidAsync(
        string? userId,
        string? securityStamp,
        CancellationToken cancellationToken = default);
}
