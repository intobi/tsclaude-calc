namespace Calculator.Services.Options;

/// <summary>Password reset settings (configuration section <c>PasswordReset</c>).</summary>
public class PasswordResetOptions
{
    /// <summary>Configuration section name.</summary>
    public const string SectionName = "PasswordReset";

    /// <summary>
    /// Returns the reset token to the caller in place of a real email. Anyone who knows an email address can
    /// then reset that account's password, so it is off by default and only enabled for local development.
    /// </summary>
    public bool ExposeResetToken { get; set; }
}
