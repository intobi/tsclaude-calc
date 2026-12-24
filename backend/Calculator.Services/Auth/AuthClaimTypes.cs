namespace Calculator.Services.Auth;

/// <summary>Custom claims in the issued JWTs.</summary>
public static class AuthClaimTypes
{
    /// <summary>The user's security stamp when the token was issued; it changes when the password is reset.</summary>
    public const string SecurityStamp = "security_stamp";
}
