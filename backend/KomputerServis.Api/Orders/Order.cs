namespace KomputerServis.Api.Orders;

internal sealed class Order
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public required string CustomerId { get; init; }
    public Guid RequestId { get; init; }
    public required string RequestHash { get; init; }
    public required string Address { get; init; }
    public string? Metro { get; init; }
    public string? Note { get; init; }
    public string Status { get; set; } = "pending";
    public long TotalMinor { get; init; }
    public DateTime? ReservationExpiresUtc { get; init; }
    public DateTime? CashReceivedUtc { get; set; }
    public string? CashRecordedBy { get; set; }
    public long DiscountMinor { get; init; }
    public string? PromotionTitle { get; init; }
    public string? PromoCode { get; init; }
    public DateTime CreatedUtc { get; init; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
    public List<OrderLine> Items { get; init; } = [];
    public List<OrderStatusChange> StatusChanges { get; init; } = [];
}

internal sealed class OrderLine
{
    public long Id { get; init; }
    public Guid ProductId { get; init; }
    public required string Sku { get; init; }
    public required string Name { get; init; }
    public int UnitPriceMinor { get; init; }
    public int Quantity { get; init; }
}

internal sealed class OrderStatusChange
{
    public long Id { get; init; }
    public required string Status { get; init; }
    public DateTime ChangedUtc { get; init; }
}