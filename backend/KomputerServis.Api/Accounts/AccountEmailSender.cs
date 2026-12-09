using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using MimeKit;

namespace KomputerServis.Api.Accounts;

internal sealed class AccountEmailSender(
    IOptions<AccountEmailOptions> options, ILogger<AccountEmailSender> logger) : IEmailSender<CustomerAccount>
{
    public Task SendConfirmationLinkAsync(CustomerAccount user, string email, string confirmationLink) =>
        SendLinkAsync(email, "KomputerServis hesabınızı təsdiqləyin",
            $"Hesabınızı təsdiqləmək üçün keçidi açın:\n{confirmationLink}\n\nKeçid 2 saat etibarlıdır.");

    public Task SendPasswordResetLinkAsync(CustomerAccount user, string email, string resetLink) =>
        SendLinkAsync(email, "KomputerServis parolunun bərpası",
            $"Parolunuzu dəyişmək üçün keçidi açın:\n{resetLink}\n\nKeçid 2 saat etibarlıdır.");

    private async Task SendLinkAsync(string email, string subject, string text)
    {
        var settings = options.Value;
        if (string.IsNullOrWhiteSpace(settings.Host) || !MailboxAddress.TryParse(settings.From, out var from)
            || settings.Port is < 1 or > 65535 || (settings.Username is null) != (settings.Password is null))
        {
            logger.LogWarning("Account email SMTP settings are missing or invalid.");
            return;
        }

        if (!MailboxAddress.TryParse(email, out var recipient))
        {
            logger.LogWarning("The account email recipient address is invalid.");
            return;
        }

        using var message = new MimeMessage
        {
            Subject = subject, Body = new TextPart("plain") { Text = text }
        };
        message.From.Add(from);
        message.To.Add(recipient);

        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        try
        {
            using var smtp = new SmtpClient();
            var security = settings.Port == 465 ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls;
            await smtp.ConnectAsync(settings.Host, settings.Port, security, timeout.Token);
            if (settings.Username is not null)
            {
                await smtp.AuthenticateAsync(settings.Username, settings.Password!, timeout.Token);
            }

            var result = await smtp.SendAsync(FormatOptions.Default, new SmtpSendRequest(message), timeout.Token);
            if (result.RejectedRecipients.Count != 0)
            {
                logger.LogWarning("The SMTP server rejected an account email.");
            }
        }
        catch (Exception exception) when (exception is IOException or System.Net.Sockets.SocketException
            or SmtpCommandException or MailKit.Security.AuthenticationException or SslHandshakeException
            or OperationCanceledException or NotSupportedException)
        {
            logger.LogWarning("Account email delivery failed ({ErrorType}).", exception.GetType().Name);
        }
    }

    public Task SendPasswordResetCodeAsync(CustomerAccount user, string email, string resetCode) =>
        throw new NotSupportedException();
}
