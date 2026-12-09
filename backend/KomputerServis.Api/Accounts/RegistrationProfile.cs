using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;

namespace KomputerServis.Api.Accounts;

public sealed partial record RegistrationProfile(
    [property: Required, StringLength(100)] string FirstName,
    [property: Required, StringLength(100)] string LastName,
    [property: Required, StringLength(50)] string Gender,
    [property: Required, Range(1, 120)] int? Age,
    string PhoneNumber) : IValidatableObject
{
    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (NormalizePhone(PhoneNumber) is null)
        {
            yield return new ValidationResult(
                "Telefon nömrəsini yerli və ya beynəlxalq formatda daxil edin.",
                [nameof(PhoneNumber)]);
        }
    }

    public static string? NormalizePhone(string? value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > 40 || !PhoneInputPattern().IsMatch(value))
        {
            return null;
        }

        var number = new string(value.Where(character => char.IsAsciiDigit(character) || character == '+').ToArray());

        if (number.Length == 10 && number.StartsWith('0'))
        {
            number = "+994" + number[1..];
        }

        if (number.StartsWith("+994", StringComparison.Ordinal) && number.Length != 13)
        {
            return null;
        }

        return InternationalPhonePattern().IsMatch(number) ? number : null;
    }

    [GeneratedRegex(@"\A\s*\+?[0-9 ()-]+\s*\z")]
    private static partial Regex PhoneInputPattern();

    [GeneratedRegex(@"\A\+[1-9][0-9]{7,14}\z")]
    private static partial Regex InternationalPhonePattern();
}
