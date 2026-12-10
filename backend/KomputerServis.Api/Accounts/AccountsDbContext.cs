using KomputerServis.Api.Administration;
using KomputerServis.Api.Catalog;
using KomputerServis.Api.Marketing;
using KomputerServis.Api.Orders;
using KomputerServis.Api.PcBuilds;
using KomputerServis.Api.Repairs;
using KomputerServis.Api.Store;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Accounts;

public sealed class AccountsDbContext(DbContextOptions<AccountsDbContext> options)
        : IdentityDbContext<CustomerAccount>(options)
{
    internal DbSet<StoreBranding> StoreBranding => Set<StoreBranding>();
    internal DbSet<SitePage> SitePages => Set<SitePage>();
    internal DbSet<SiteFooter> SiteFooters => Set<SiteFooter>();
    internal DbSet<Product> Products => Set<Product>();
    internal DbSet<Brand> Brands => Set<Brand>();
    internal DbSet<StaffAccess> StaffAccess => Set<StaffAccess>();
    internal DbSet<AuditEvent> AuditEvents => Set<AuditEvent>();
    internal DbSet<CatalogFilter> CatalogFilters => Set<CatalogFilter>();
    internal DbSet<Order> Orders => Set<Order>();
    internal DbSet<Basket> Baskets => Set<Basket>();
    internal DbSet<SavedAddress> SavedAddresses => Set<SavedAddress>();
    internal DbSet<Promotion> Promotions => Set<Promotion>();
    internal DbSet<StoreBanner> StoreBanners => Set<StoreBanner>();
    internal DbSet<BuildBenchmark> BuildBenchmarks => Set<BuildBenchmark>();
    internal DbSet<CustomerDevice> CustomerDevices => Set<CustomerDevice>();
    internal DbSet<DeviceModelImage> DeviceModelImages => Set<DeviceModelImage>();
    internal DbSet<RepairRequest> Repairs => Set<RepairRequest>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.Entity<BuildBenchmark>().HasIndex(item => new { item.BuildKey, item.RecordedUtc });

        var devices = builder.Entity<CustomerDevice>();
        devices.HasIndex(device => new { device.CustomerId, device.CreatedUtc });
        devices.HasOne<CustomerAccount>().WithMany().HasForeignKey(device => device.CustomerId).OnDelete(DeleteBehavior.Cascade);

        var repairs = builder.Entity<RepairRequest>();
        repairs.HasIndex(repair => new { repair.CustomerId, repair.CreatedUtc });
        repairs.HasOne<CustomerAccount>().WithMany().HasForeignKey(repair => repair.CustomerId).OnDelete(DeleteBehavior.Restrict);

        builder.Entity<SitePage>().HasKey(page => page.Slug);

        var staff = builder.Entity<StaffAccess>();
        staff.HasKey(access => access.CustomerId);
        staff.Property(access => access.PermissionsJson).IsConcurrencyToken();
        builder.Entity<AuditEvent>().HasIndex(item => new { item.Entity, item.EntityId, item.Id });
        staff.HasOne<CustomerAccount>().WithOne().HasForeignKey<StaffAccess>(access => access.CustomerId).OnDelete(DeleteBehavior.Cascade);

        var addresses = builder.Entity<SavedAddress>();
        addresses.HasIndex(address => address.CustomerId);
        addresses.HasOne<CustomerAccount>().WithMany().HasForeignKey(address => address.CustomerId).OnDelete(DeleteBehavior.Cascade);
        builder.Entity<StoreBanner>().HasOne<Promotion>().WithMany().HasForeignKey(banner => banner.PromotionId).OnDelete(DeleteBehavior.Restrict);

        var promotions = builder.Entity<Promotion>();
        promotions.HasIndex(item => item.Code).IsUnique();
        promotions.Property(item => item.Version).IsConcurrencyToken();
        builder.Entity<StoreBanner>().HasIndex(item => new { item.Enabled, item.StartsUtc, item.EndsUtc });

        var baskets = builder.Entity<Basket>();
        baskets.HasKey(basket => basket.CustomerId);
        baskets.Property(basket => basket.Version).IsConcurrencyToken();
        baskets.HasOne<CustomerAccount>().WithOne().HasForeignKey<Basket>(basket => basket.CustomerId).OnDelete(DeleteBehavior.Cascade);

        var orders = builder.Entity<Order>();
        orders.HasIndex(order => new { order.CustomerId, order.RequestId }).IsUnique();
        orders.HasIndex(order => new { order.CustomerId, order.CreatedUtc });
        orders.Property(order => order.Status).IsConcurrencyToken();
        orders.Property(order => order.CashReceivedUtc).IsConcurrencyToken();
        orders.HasIndex(order => order.CashReceivedUtc);
        orders.HasIndex(order => new { order.Status, order.ReservationExpiresUtc });
        orders.HasMany(order => order.Items).WithOne().IsRequired();
        orders.HasMany(order => order.StatusChanges).WithOne().IsRequired();
        orders.HasOne<CustomerAccount>().WithMany().HasForeignKey(order => order.CustomerId).OnDelete(DeleteBehavior.Restrict);
        builder.Entity<OrderLine>().HasOne<Product>().WithMany().HasForeignKey(item => item.ProductId).OnDelete(DeleteBehavior.Restrict);

        var products = builder.Entity<Product>();
        builder.Entity<Brand>().HasKey(brand => brand.Slug);
        builder.Entity<CatalogFilter>().HasKey(filter => filter.Key);
        var filterValues = builder.Entity<ProductFilterValue>();
        filterValues.HasKey(item => new { item.ProductId, item.FilterKey });
        filterValues.HasOne<CatalogFilter>().WithMany().HasForeignKey(item => item.FilterKey).OnDelete(DeleteBehavior.Restrict);
        filterValues.HasIndex(item => new { item.FilterKey, item.Value });
        products.HasMany(product => product.FilterValues).WithOne().HasForeignKey(item => item.ProductId);
        products.HasOne<Brand>().WithMany().HasForeignKey(product => product.BrandSlug).OnDelete(DeleteBehavior.Restrict);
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
