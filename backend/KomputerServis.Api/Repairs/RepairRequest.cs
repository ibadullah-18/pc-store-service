using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace KomputerServis.Api.Repairs;

internal sealed record DeviceDetails(
    [property: Required] string Type,
    [property: Required, StringLength(120)] string Model,
    [property: StringLength(100)] string? Brand,
    [property: StringLength(120)] string? Cpu,
    [property: StringLength(120)] string? Ram,
    [property: StringLength(120)] string? Gpu,
    [property: StringLength(120)] string? Motherboard,
    [property: StringLength(120)] string? Storage)
{
    internal bool IsValid() =>
        Type is "laptop" or "desktop"
        && Validator.TryValidateObject(this, new ValidationContext(this), null, validateAllProperties: true);

    internal string AsSnapshot() => JsonSerializer.Serialize(this with
    {
        Model = Model.Trim(), Brand = Brand?.Trim(), Cpu = Cpu?.Trim(), Ram = Ram?.Trim(),
        Gpu = Gpu?.Trim(), Motherboard = Motherboard?.Trim(), Storage = Storage?.Trim()
    });

    internal static DeviceDetails FromSnapshot(string snapshot) => JsonSerializer.Deserialize<DeviceDetails>(snapshot)!;
}

internal sealed class CustomerDevice
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public required string CustomerId { get; init; }
    public required string Details { get; set; }
    public DateTime CreatedUtc { get; init; } = DateTime.UtcNow;
}

internal sealed class RepairRequest
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public required string CustomerId { get; init; }
    public Guid? DeviceId { get; init; }
    public required string DeviceSnapshot { get; init; }
    public required string Problem { get; init; }
    public string Status { get; set; } = "submitted";
    public string Transcript { get; set; } = "[]";
    public string? AiSummary { get; set; }
    public DateTime? HandedOffUtc { get; set; }
    public long ConversationVersion { get; set; }

    internal RepairMessage[] Messages() => JsonSerializer.Deserialize<RepairMessage[]>(Transcript)!;
    public DateTime CreatedUtc { get; init; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}
