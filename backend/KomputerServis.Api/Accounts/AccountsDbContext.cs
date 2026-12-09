using KomputerServis.Api.Catalog;
using KomputerServis.Api.Store;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Accounts;

public sealed class AccountsDbContext(DbContextOptions<AccountsDbContext> options)
        : IdentityDbContext<CustomerAccount>(options)
{
    internal DbSet<StoreBranding> StoreBranding => Set<StoreBranding>();
    internal DbSet<Product> Products => Set<Product>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        var products = builder.Entity<Product>();
        products.HasIndex(product => product.Sku).IsUnique();
        products.HasIndex(product => new { product.Published, product.Category, product.SearchName, product.Id });
        products.Property(product => product.Version).IsConcurrencyToken();
        products.ToTable(table =>
        {
            table.HasCheckConstraint("CK_Products_PriceMinor", "PriceMinor > 0");
            table.HasCheckConstraint("CK_Products_Stock", "Stock >= 0");
        });
    }
}
