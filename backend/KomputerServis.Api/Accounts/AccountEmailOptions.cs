namespace KomputerServis.Api.Accounts;

internal sealed class AccountEmailOptions
{
    public string? ConfirmationPage { get; init; }
    public string? PasswordResetPage { get; init; }
    public string? Host { get; init; }
    public int Port { get; init; } = 587;
    public string? From { get; init; }
    public string? Username { get; init; }
    public string? Password { get; init; }
}
