using KomputerServis.Api.Accounts;
using KomputerServis.Api.PcBuilds;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Catalog;

/// <summary>
/// Opt-in demo components for the PC builder. Real retail models with plausible
/// specifications, so every compatibility rule can be tried locally: two sockets,
/// DDR4 and DDR5 boards, an mATX-only case, an unverified CPU and one sold-out part.
/// </summary>
internal static class DemoPcParts
{
    private static readonly Guid Ryzen7600 = Guid.Parse("5f0c1a10-7600-4a5d-9a01-000000000001");
    private static readonly Guid Ryzen7800X3D = Guid.Parse("5f0c1a10-7800-4a5d-9a01-000000000002");
    private static readonly Guid Core14600K = Guid.Parse("5f0c1a10-1460-4a5d-9a01-000000000003");
    private static readonly Guid Core14700K = Guid.Parse("5f0c1a10-1470-4a5d-9a01-000000000004");

    private sealed record Part(Guid Id, string Sku, string Name, string Description, int Price, int Stock, PartSpec Spec);

    private static PartSpec Spec(string kind, string? socket = null, string? memory = null, string? formFactor = null,
        int? watts = null, int? length = null, int? maxGpu = null, string[]? formFactors = null, Guid[]? cpus = null) =>
        new(kind, socket, memory, formFactor, watts, length, maxGpu, formFactors, cpus);

    private static readonly Part[] Parts =
    [
        new(Ryzen7600, "DEMO-PC-CPU-01", "AMD Ryzen 5 7600", "6 nüvə, 12 axın, 5.1 GHz-ə qədər. AM5 soketi.", 38900, 7,
            Spec("cpu", socket: "AM5", watts: 88)),
        new(Ryzen7800X3D, "DEMO-PC-CPU-02", "AMD Ryzen 7 7800X3D", "8 nüvə, 96 MB 3D V-Cache. Oyun üçün ən sürətli seçimlərdən.", 79900, 3,
            Spec("cpu", socket: "AM5", watts: 120)),
        new(Core14600K, "DEMO-PC-CPU-03", "Intel Core i5-14600K", "14 nüvə (6P + 8E), 5.3 GHz-ə qədər. LGA1700 soketi.", 57900, 4,
            Spec("cpu", socket: "LGA1700", watts: 181)),
        new(Core14700K, "DEMO-PC-CPU-04", "Intel Core i7-14700K", "20 nüvə (8P + 12E), 5.6 GHz-ə qədər. LGA1700 soketi.", 74900, 0,
            Spec("cpu", socket: "LGA1700", watts: 253)),

        new(Guid.Parse("5f0c1a10-b650-4a5d-9a02-000000000001"), "DEMO-PC-MB-01", "MSI MAG B650 Tomahawk WiFi",
            "AM5, DDR5, ATX. Wi-Fi 6E, iki M.2 yuvası.", 46900, 5,
            Spec("motherboard", socket: "AM5", memory: "DDR5", formFactor: "ATX", cpus: [Ryzen7600, Ryzen7800X3D])),
        new(Guid.Parse("5f0c1a10-b650-4a5d-9a02-000000000002"), "DEMO-PC-MB-02", "ASUS TUF Gaming B650M-Plus",
            "AM5, DDR5, mATX. Kompakt yığımlar üçün.", 38900, 4,
            Spec("motherboard", socket: "AM5", memory: "DDR5", formFactor: "MATX", cpus: [Ryzen7600])),
        new(Guid.Parse("5f0c1a10-0790-4a5d-9a02-000000000003"), "DEMO-PC-MB-03", "MSI PRO Z790-P WiFi",
            "LGA1700, DDR5, ATX. Prosessoru overclock etməyə imkan verir.", 45900, 3,
            Spec("motherboard", socket: "LGA1700", memory: "DDR5", formFactor: "ATX", cpus: [Core14600K, Core14700K])),
        new(Guid.Parse("5f0c1a10-b760-4a5d-9a02-000000000004"), "DEMO-PC-MB-04", "Gigabyte B760M DS3H DDR4",
            "LGA1700, DDR4, mATX. Büdcə yığımları üçün.", 25900, 6,
            Spec("motherboard", socket: "LGA1700", memory: "DDR4", formFactor: "MATX", cpus: [Core14600K])),

        new(Guid.Parse("5f0c1a10-0d45-4a5d-9a03-000000000001"), "DEMO-PC-RAM-01", "Kingston FURY Beast 16 GB DDR4-3200",
            "2 × 8 GB, CL16.", 11900, 9, Spec("memory", memory: "DDR4")),
        new(Guid.Parse("5f0c1a10-0d55-4a5d-9a03-000000000002"), "DEMO-PC-RAM-02", "G.Skill Trident Z5 RGB 32 GB DDR5-6400",
            "2 × 16 GB, CL32, RGB işıqlandırma.", 28900, 2, Spec("memory", memory: "DDR5")),

        new(Guid.Parse("5f0c1a10-4060-4a5d-9a04-000000000001"), "DEMO-PC-GPU-01", "MSI GeForce RTX 4060 Ventus 2X 8G",
            "8 GB GDDR6, DLSS 3. 1080p oyun üçün.", 64900, 8, Spec("gpu", watts: 115, length: 199)),
        new(Guid.Parse("5f0c1a10-4070-4a5d-9a04-000000000002"), "DEMO-PC-GPU-02", "ASUS Dual GeForce RTX 4070 Super 12G",
            "12 GB GDDR6X, DLSS 3. 1440p oyun üçün.", 134900, 4, Spec("gpu", watts: 220, length: 267)),
        new(Guid.Parse("5f0c1a10-7800-4a5d-9a04-000000000003"), "DEMO-PC-GPU-03", "Sapphire Pulse Radeon RX 7800 XT 16G",
            "16 GB GDDR6. 1440p oyun üçün.", 109900, 3, Spec("gpu", watts: 263, length: 280)),
        new(Guid.Parse("5f0c1a10-4080-4a5d-9a04-000000000004"), "DEMO-PC-GPU-04", "Gigabyte GeForce RTX 4080 Super Gaming OC 16G",
            "16 GB GDDR6X, DLSS 3. 4K oyun üçün.", 229900, 1, Spec("gpu", watts: 320, length: 342)),

        new(Guid.Parse("5f0c1a10-0650-4a5d-9a05-000000000001"), "DEMO-PC-PSU-01", "Corsair RM650e 650W",
            "80 Plus Gold, tam modul.", 18900, 6, Spec("psu", watts: 650)),
        new(Guid.Parse("5f0c1a10-0850-4a5d-9a05-000000000002"), "DEMO-PC-PSU-02", "be quiet! Pure Power 12 M 850W",
            "80 Plus Gold, ATX 3.0, 12VHPWR kabeli.", 25900, 5, Spec("psu", watts: 850)),
        new(Guid.Parse("5f0c1a10-1000-4a5d-9a05-000000000003"), "DEMO-PC-PSU-03", "Corsair RM1000x 1000W",
            "80 Plus Gold, tam modul, 10 il zəmanət.", 38900, 2, Spec("psu", watts: 1000)),

        new(Guid.Parse("5f0c1a10-00c5-4a5d-9a06-000000000001"), "DEMO-PC-CASE-01", "NZXT H5 Flow",
            "Orta ölçülü kasa, perforasiyalı ön panel, şüşə yan panel.", 19900, 5,
            Spec("case", maxGpu: 365, formFactors: ["ATX", "MATX", "ITX"])),
        new(Guid.Parse("5f0c1a10-00c5-4a5d-9a06-000000000002"), "DEMO-PC-CASE-02", "Lian Li O11 Dynamic EVO",
            "Panoramik şüşə, iki kameralı quruluş.", 34900, 2,
            Spec("case", maxGpu: 422, formFactors: ["E-ATX", "ATX", "MATX", "ITX"])),
        new(Guid.Parse("5f0c1a10-00c5-4a5d-9a06-000000000003"), "DEMO-PC-CASE-03", "Cooler Master MasterBox Q300L",
            "Kompakt mATX kasa, maqnitli toz filtri.", 11900, 7,
            Spec("case", maxGpu: 360, formFactors: ["MATX", "ITX"])),

        new(Guid.Parse("5f0c1a10-0c01-4a5d-9a07-000000000001"), "DEMO-PC-COOL-01", "DeepCool AK620 (AM5 montajı)",
            "İki qüllə, iki 120 mm ventilyator.", 13900, 6, Spec("cooler", socket: "AM5")),
        new(Guid.Parse("5f0c1a10-0c01-4a5d-9a07-000000000002"), "DEMO-PC-COOL-02", "Arctic Liquid Freezer III 360 (AM5 montajı)",
            "360 mm maye soyutma.", 24900, 3, Spec("cooler", socket: "AM5")),
        new(Guid.Parse("5f0c1a10-0c01-4a5d-9a07-000000000003"), "DEMO-PC-COOL-03", "DeepCool AK620 (LGA1700 montajı)",
            "İki qüllə, iki 120 mm ventilyator.", 13900, 4, Spec("cooler", socket: "LGA1700")),
        new(Guid.Parse("5f0c1a10-0c01-4a5d-9a07-000000000004"), "DEMO-PC-COOL-04", "Arctic Liquid Freezer III 240 (LGA1700 montajı)",
            "240 mm maye soyutma.", 19900, 2, Spec("cooler", socket: "LGA1700")),

        new(Guid.Parse("5f0c1a10-55d0-4a5d-9a08-000000000001"), "DEMO-PC-SSD-01", "Samsung 990 Pro 2 TB",
            "PCIe 4.0 NVMe, 7450 MB/s-ə qədər oxuma.", 38900, 3, Spec("storage")),
        new(Guid.Parse("5f0c1a10-55d0-4a5d-9a08-000000000002"), "DEMO-PC-SSD-02", "WD Blue SN580 500 GB",
            "PCIe 4.0 NVMe, gündəlik istifadə üçün.", 9900, 10, Spec("storage")),
    ];

    /// <summary>Existing demo components that also belong in the builder.</summary>
    private static readonly (string Sku, PartSpec Spec)[] Existing =
    [
        ("DEMO-KS-02", Spec("storage")),
        ("DEMO-KS-04", Spec("memory", memory: "DDR5")),
    ];

    internal static async Task<int> SeedAsync(AccountsDbContext database)
    {
        var inserted = 0;
        foreach (var part in Parts)
        {
            inserted += await database.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO Products (Id, Sku, Name, SearchName, Category, Description, PriceMinor, Stock, Published, Version,
                    PcPartKind, PcSpecification)
                VALUES ({part.Id}, {part.Sku}, {part.Name}, {part.Name.ToUpperInvariant()}, 'component', {part.Description},
                    {part.Price}, {part.Stock}, 1, 1, {part.Spec.Kind}, {part.Spec.Normalize()})
                ON CONFLICT (Sku) DO NOTHING
                """);
        }

        foreach (var (sku, spec) in Existing)
        {
            await database.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE Products SET PcPartKind = {spec.Kind}, PcSpecification = {spec.Normalize()}, Version = Version + 1
                WHERE Sku = {sku} AND PcPartKind IS NULL
                """);
        }

        return inserted;
    }
}
