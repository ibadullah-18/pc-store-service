using Microsoft.AspNetCore.Identity;

namespace KomputerServis.Api.Accounts;

public sealed class CustomerAccount : IdentityUser
{
    public required string FirstName { get; init; }
    public required string LastName { get; init; }
    public required string Gender { get; init; }
    public required int Age { get; init; }
}
