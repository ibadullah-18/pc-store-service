using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Catalog;

internal static class DemoCatalog
{
    internal static async Task<int> SeedAsync(AccountsDbContext database)
    {
        var products = new (string Sku, string Name, string Category, string Description, int Price, int Stock)[]
        {
            ("DEMO-KS-01", "Orbit Gaming PC", "computer", "Ryzen 5, RTX 4060, 16 GB RAM və 1 TB SSD.", 159900, 5),
            ("DEMO-KS-02", "Kingston NV3 1 TB", "component", "Gündəlik istifadə və oyun üçün M.2 NVMe SSD.", 12900, 8),
            ("DEMO-KS-03", "Logitech G305", "accessory", "Kompakt, simsiz oyun siçanı.", 11900, 2),
            ("DEMO-KS-04", "Corsair Vengeance 32 GB", "component", "İki 16 GB moduldan ibarət DDR5 yaddaş dəsti.", 21900, 6)
        };

        var inserted = 0;
        await using var transaction = await database.Database.BeginTransactionAsync();
        foreach (var product in products)
        {
            inserted += await database.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO Products (Id, Sku, Name, SearchName, Category, Description, PriceMinor, Stock, Published, Version)
                VALUES ({Guid.NewGuid()}, {product.Sku}, {product.Name}, {product.Name.ToUpperInvariant()}, {product.Category},
                    {product.Description}, {product.Price}, {product.Stock}, 1, 1)
                ON CONFLICT (Sku) DO NOTHING
                """);
        }

        inserted += await DemoPcParts.SeedAsync(database);
        await transaction.CommitAsync();
        return inserted;
    }
}
