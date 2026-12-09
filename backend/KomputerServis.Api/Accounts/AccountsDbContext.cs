using KomputerServis.Api.Store;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Accounts;

public sealed class AccountsDbContext(DbContextOptions<AccountsDbContext> options)
        : IdentityDbContext<CustomerAccount>(options)
{
    internal DbSet<StoreBranding> StoreBranding => Set<StoreBranding>();
}
