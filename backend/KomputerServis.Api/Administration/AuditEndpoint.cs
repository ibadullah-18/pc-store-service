using System.Security.Claims;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Catalog;
using KomputerServis.Api.Marketing;
using KomputerServis.Api.Orders;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace KomputerServis.Api.Administration;

internal sealed class AuditEvent
{
    public long Id { get; init; }
    public required string Entity { get; init; }
    public required string EntityId { get; init; }
    public required string Action { get; init; }
    public string? ActorId { get; init; }
    public string? RequestId { get; init; }
    public required string Changes { get; init; }
    public DateTime OccurredUtc { get; init; } = DateTime.UtcNow;
}

internal sealed class AuditInterceptor(IHttpContextAccessor accessor) : SaveChangesInterceptor
{
    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData,
        InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        if (eventData.Context is AccountsDbContext database)
        {
            Capture(database);
        }

        return ValueTask.FromResult(result);
    }

    private void Capture(AccountsDbContext database)
    {
        var http = accessor.HttpContext;
        var actor = http?.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var entries = database.ChangeTracker.Entries().Where(entry =>
            entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray();
        foreach (var entry in entries)
        {
            (string Entity, string Id, string[] Fields) tracked = entry.Entity switch
            {
                Product item => ("product", item.Id.ToString(), ["PriceMinor", "Stock", "Published"]),
                Order item when entry.State == EntityState.Modified =>
                    ("order", item.Id.ToString(), ["Status", "CashReceivedUtc", "CashRecordedBy"]),
                Promotion item => ("promotion", item.Id.ToString(),
                    ["Title", "Code", "Percent", "MinimumSubtotalMinor", "MaxUses", "Enabled", "StartsUtc", "EndsUtc"]),
                StaffAccess item => ("staff", item.CustomerId, ["PermissionsJson"]),
                _ => ("", "", [])
            };

            var changes = entry.Properties.Where(property => tracked.Fields.Contains(property.Metadata.Name)
                && (entry.State != EntityState.Modified || property.IsModified && !Equals(property.OriginalValue, property.CurrentValue)))
                .ToDictionary(property => property.Metadata.Name, property => new
                {
                    before = entry.State == EntityState.Added ? null : property.OriginalValue,
                    after = entry.State == EntityState.Deleted ? null : property.CurrentValue
                });
            if (changes.Count > 0)
            {
                database.AuditEvents.Add(new AuditEvent
                {
                    Entity = tracked.Entity, EntityId = tracked.Id, Action = entry.State.ToString().ToLowerInvariant(),
                    ActorId = actor, RequestId = http?.TraceIdentifier, Changes = JsonSerializer.Serialize(changes)
                });
            }
        }
    }
}

internal static class AuditEndpoint
{
    internal static void MapAudit(this WebApplication app) =>
        app.MapGet("/api/admin/audit", ListAsync)
            .RequireAuthorization(policy => policy.RequireRole(AdministratorProvisioning.Role));

    private static async Task<IResult> ListAsync(string? entity, string? entityId, long? beforeId,
        AccountsDbContext database, HttpResponse response, CancellationToken token)
    {
        response.Headers.CacheControl = "no-store";
        if (entity is not (null or "product" or "order" or "promotion" or "staff")
            || entityId?.Length > 100 || beforeId is <= 0)
        {
            return Results.BadRequest();
        }

        var rows = await database.AuditEvents.AsNoTracking()
            .Where(item => (entity == null || item.Entity == entity) && (entityId == null || item.EntityId == entityId)
                && (beforeId == null || item.Id < beforeId))
            .OrderByDescending(item => item.Id).Take(100).ToListAsync(token);
        // Actors and the accounts behind staff-access rows are shown by e-mail, which outlives a revoked grant.
        var accountIds = rows.Select(item => item.ActorId).OfType<string>()
            .Concat(rows.Where(item => item.Entity == "staff").Select(item => item.EntityId)).Distinct().ToArray();
        var actors = await database.Users.AsNoTracking().Where(account => accountIds.Contains(account.Id))
            .Select(account => new { account.Id, account.Email }).ToDictionaryAsync(account => account.Id, account => account.Email, token);
        return Results.Ok(rows.Select(item => new
        {
            item.Id, item.Entity, item.EntityId, item.Action, item.ActorId,
            actorEmail = item.ActorId is not null && actors.TryGetValue(item.ActorId, out var email) ? email : null,
            subjectEmail = item.Entity == "staff" && actors.TryGetValue(item.EntityId, out var subject) ? subject : null,
            item.RequestId,
            changes = JsonSerializer.Deserialize<JsonElement>(item.Changes),
            occurredUtc = DateTime.SpecifyKind(item.OccurredUtc, DateTimeKind.Utc)
        }));
    }
}
