using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using KomputerServis.Api.Catalog;

namespace KomputerServis.Api.PcBuilds;

internal sealed record PartSpec(
    [property: Required] string Kind,
    [property: StringLength(40)] string? Socket,
    [property: StringLength(20)] string? MemoryStandard,
    [property: StringLength(40)] string? FormFactor,
    [property: Range(1, 4000)] int? PowerWatts,
    [property: Range(1, 1000)] int? LengthMm,
    [property: Range(1, 1000)] int? MaxGpuLengthMm,
    string[]? SupportedFormFactors,
    Guid[]? SupportedCpuProductIds)
{
    internal static readonly string[] Kinds =
        ["cpu", "motherboard", "memory", "gpu", "psu", "case", "storage", "cooler"];

    internal bool IsValid() =>
        Validator.TryValidateObject(this, new ValidationContext(this), null, true)
        && (SupportedFormFactors is null || SupportedFormFactors is { Length: <= 16 }
            && SupportedFormFactors.All(value => !string.IsNullOrWhiteSpace(value) && value.Length <= 40))
        && (SupportedCpuProductIds is null || SupportedCpuProductIds.Length <= 500)
        && Kind switch
        {
            "cpu" => !string.IsNullOrWhiteSpace(Socket) && PowerWatts is not null,
            "motherboard" => !string.IsNullOrWhiteSpace(Socket) && !string.IsNullOrWhiteSpace(MemoryStandard)
                && !string.IsNullOrWhiteSpace(FormFactor),
            "memory" => !string.IsNullOrWhiteSpace(MemoryStandard),
            "gpu" => PowerWatts is not null && LengthMm is not null,
            "psu" => PowerWatts is not null,
            "case" => MaxGpuLengthMm is not null && SupportedFormFactors is { Length: > 0 },
            "cooler" => !string.IsNullOrWhiteSpace(Socket),
            "storage" => true,
            _ => false
        };

    internal string Normalize() => JsonSerializer.Serialize(this with
    {
        Socket = NormalizeValue(Socket), MemoryStandard = NormalizeValue(MemoryStandard),
        FormFactor = NormalizeValue(FormFactor), SupportedFormFactors = SupportedFormFactors?.Select(value => NormalizeValue(value)!).ToArray()
    });

    private static string? NormalizeValue(string? value) => value?.Trim().ToUpperInvariant();
}

internal static class PcCompatibility
{
    internal sealed record Issue(string Code, string[]? Parts = null);

    internal static PartSpec? ReadSpec(Product product) =>
        product.PcSpecification is null ? null : JsonSerializer.Deserialize<PartSpec>(product.PcSpecification);

    internal static List<Issue> Check(IEnumerable<Product> selected)
    {
        var issues = new List<Issue>();
        var parts = new Dictionary<string, (Guid Id, PartSpec Spec)>();

        foreach (var product in selected)
        {
            var spec = ReadSpec(product);
            if (spec is null)
            {
                issues.Add(new Issue("missing-specification", [product.Sku]));
            }
            else if (!parts.TryAdd(spec.Kind, (product.Id, spec)))
            {
                issues.Add(new Issue("duplicate-part-kind", [spec.Kind]));
            }

            if (product.Stock == 0)
            {
                issues.Add(new Issue("out-of-stock", [product.Sku]));
            }
        }

        var missing = PartSpec.Kinds.Where(kind => !parts.ContainsKey(kind)).ToArray();
        if (missing.Length > 0)
        {
            issues.Add(new Issue("missing-parts", missing));
        }

        var cpu = parts.GetValueOrDefault("cpu");
        var board = parts.GetValueOrDefault("motherboard").Spec;
        var ram = parts.GetValueOrDefault("memory").Spec;
        var gpu = parts.GetValueOrDefault("gpu").Spec;
        var psu = parts.GetValueOrDefault("psu").Spec;
        var chassis = parts.GetValueOrDefault("case").Spec;
        var cooler = parts.GetValueOrDefault("cooler").Spec;

        if (cpu.Spec is not null && board is not null)
        {
            if (cpu.Spec.Socket != board.Socket)
            {
                issues.Add(new Issue("cpu-socket-mismatch"));
            }
            else if (board.SupportedCpuProductIds?.Contains(cpu.Id) != true)
            {
                issues.Add(new Issue("cpu-support-unverified"));
            }
        }

        if (board is not null && ram is not null && board.MemoryStandard != ram.MemoryStandard)
        {
            issues.Add(new Issue("memory-standard-mismatch"));
        }

        if (board is not null && chassis is not null && !chassis.SupportedFormFactors!.Contains(board.FormFactor!))
        {
            issues.Add(new Issue("motherboard-case-mismatch"));
        }

        if (gpu is not null && chassis is not null && gpu.LengthMm > chassis.MaxGpuLengthMm)
        {
            issues.Add(new Issue("gpu-too-long"));
        }

        if (cpu.Spec is not null && cooler is not null && cpu.Spec.Socket != cooler.Socket)
        {
            issues.Add(new Issue("cooler-socket-mismatch"));
        }

        if (cpu.Spec is not null && gpu is not null && psu is not null
            && psu.PowerWatts < (cpu.Spec.PowerWatts!.Value + gpu.PowerWatts!.Value + 75) * 1.25m)
        {
            issues.Add(new Issue("insufficient-power-headroom"));
        }

        return issues;
    }
}
