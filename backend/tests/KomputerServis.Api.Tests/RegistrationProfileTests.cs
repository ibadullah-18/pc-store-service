using System.ComponentModel.DataAnnotations;
using KomputerServis.Api.Accounts;

namespace KomputerServis.Api.Tests;

public sealed class RegistrationProfileTests
{
    [Theory]
    [InlineData("050 123 45 67", "+994501234567")]
    [InlineData("+994 (50) 123-45-67", "+994501234567")]
    [InlineData("+90 532 123 45 67", "+905321234567")]
    public void Normalizes_phone_without_sms(string input, string expected)
    {
        Assert.Equal(expected, RegistrationProfile.NormalizePhone(input));
    }

    [Theory]
    [InlineData("")]
    [InlineData("05012345")]
    [InlineData("+994501234567 ext 1")]
    [InlineData("++994501234567")]
    public void Rejects_missing_or_malformed_phone(string input)
    {
        var profile = ValidProfile with { PhoneNumber = input };

        Assert.Contains(Validate(profile), result => result.MemberNames.Contains(nameof(profile.PhoneNumber)));
    }

    [Theory]
    [InlineData("", "Əliyev", "Kişi", 29, nameof(RegistrationProfile.FirstName))]
    [InlineData("Əli", " ", "Kişi", 29, nameof(RegistrationProfile.LastName))]
    [InlineData("Əli", "Əliyev", "", 29, nameof(RegistrationProfile.Gender))]
    [InlineData("Əli", "Əliyev", "Kişi", null, nameof(RegistrationProfile.Age))]
    [InlineData("Əli", "Əliyev", "Kişi", 121, nameof(RegistrationProfile.Age))]
    public void Reports_invalid_required_profile_field(
        string firstName, string lastName, string gender, int? age, string field)
    {
        var profile = ValidProfile with { FirstName = firstName, LastName = lastName, Gender = gender, Age = age };

        Assert.Contains(Validate(profile), result => result.MemberNames.Contains(field));
    }

    [Fact]
    public void Accepts_profile_with_azerbaijani_letters()
    {
        Assert.Empty(Validate(ValidProfile));
    }

    private static RegistrationProfile ValidProfile => new("Əli", "Əliyev", "Kişi", 29, "0501234567");

    private static List<ValidationResult> Validate(RegistrationProfile profile)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(profile, new ValidationContext(profile), results, validateAllProperties: true);
        return results;
    }
}
