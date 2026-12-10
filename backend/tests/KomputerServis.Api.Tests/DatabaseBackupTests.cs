using KomputerServis.Api.Accounts;
using KomputerServis.Api.Administration;
using KomputerServis.Api.Catalog;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Tests;

public sealed class DatabaseBackupTests
{
    [Fact]
    public async Task Backup_reopens_as_an_independent_database_without_overwriting_the_snapshot()
    {
        var directory = Directory.CreateTempSubdirectory("pc-store-backup-");
        try
        {
            await using var source = Open(Path.Combine(directory.FullName, "source.db"));
            await source.Database.MigrateAsync();
            // Four storefront products plus the 26 PC builder parts.
            Assert.Equal(30, await DemoCatalog.SeedAsync(source));

            var archive = Path.Combine(directory.FullName, "archive.db");
            DatabaseBackup.Create(source, archive);
            DatabaseBackup.Verify(archive);
            Assert.Throws<IOException>(() => DatabaseBackup.Create(source, archive));

            var recoveredPath = Path.Combine(directory.FullName, "recovered.db");
            File.Copy(archive, recoveredPath);
            await using var recovered = Open(recoveredPath);
            Assert.Empty(await recovered.Database.GetPendingMigrationsAsync());
            Assert.Equal(30, await recovered.Products.CountAsync());
            Assert.Equal(159900, await recovered.Products.Where(item => item.Sku == "DEMO-KS-01")
                .Select(item => item.PriceMinor).SingleAsync());
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    private static AccountsDbContext Open(string path) => new(
        new DbContextOptionsBuilder<AccountsDbContext>().UseSqlite($"Data Source={path};Pooling=False").Options);
}
