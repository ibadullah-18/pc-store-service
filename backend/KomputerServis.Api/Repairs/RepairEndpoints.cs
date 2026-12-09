using KomputerServis.Api.Administration;
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Repairs;

internal static class RepairEndpoints
{
    internal sealed record SubmitRequest(Guid? DeviceId, DeviceDetails? Device,
        [property: Required, StringLength(4000)] string Problem);

    internal sealed record StatusInput(string Status);
    internal sealed record MessageInput([property: Required, StringLength(1500)] string Text, bool AllowAiProcessing);
    internal sealed record HandoffInput(bool AllowAiProcessing);

    internal static void MapRepairs(this WebApplication app)
    {
        var repairs = app.MapGroup("/api/repairs").RequireAuthorization();
        repairs.AddEndpointFilter(NoCacheAsync);
        repairs.MapPost("", SubmitAsync);
        repairs.MapGet("", (ClaimsPrincipal user, AccountsDbContext database, CancellationToken token) =>
            ListAsync(Owned(database, user), token));
        repairs.MapGet("/{id:guid}", GetCustomerAsync);
        repairs.MapPost("/{id:guid}/messages", AddMessageAsync).RequireRateLimiting("repair-ai");
        repairs.MapPost("/{id:guid}/handoff", HandoffAsync).RequireRateLimiting("repair-ai");

        var admin = app.MapGroup("/api/admin/repairs")
            .RequireStaffPermission(StaffPermissions.Repairs);
        admin.AddEndpointFilter(NoCacheAsync);
        admin.MapGet("", (AccountsDbContext database, CancellationToken token) => ListAsync(database.Repairs, token));
        admin.MapGet("/{id:guid}", GetAdminAsync);
        admin.MapPut("/{id:guid}/status", UpdateStatusAsync);
    }

    private static async ValueTask<object?> NoCacheAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        context.HttpContext.Response.Headers.CacheControl = "no-store";
        return await next(context);
    }

    private static async Task<IResult> SubmitAsync(SubmitRequest input, HttpRequest request,
        ClaimsPrincipal user, AccountsDbContext database, CancellationToken token)
    {
        if (!CustomerDeviceEndpoints.CanWrite(request)
            || !Validator.TryValidateObject(input, new ValidationContext(input), null, validateAllProperties: true)
            || (input.DeviceId is null) == (input.Device is null))
        {
            return Results.BadRequest();
        }

        string snapshot;
        if (input.DeviceId is Guid deviceId)
        {
            var device = await CustomerDeviceEndpoints.Owned(database, user)
                .SingleOrDefaultAsync(device => device.Id == deviceId, token);
            if (device is null)
            {
                return Results.NotFound();
            }

            snapshot = device.Details;
        }
        else
        {
            if (!input.Device!.IsValid())
            {
                return Results.BadRequest();
            }

            snapshot = input.Device.AsSnapshot();
        }

        var repair = new RepairRequest
        {
            CustomerId = CustomerDeviceEndpoints.CustomerId(user), DeviceId = input.DeviceId,
            DeviceSnapshot = snapshot, Problem = input.Problem.Trim()
        };
        database.Repairs.Add(repair);
        await database.SaveChangesAsync(token);
        return Results.Created($"/api/repairs/{repair.Id}", View(repair));
    }

    private static async Task<IResult> ListAsync(IQueryable<RepairRequest> repairs, CancellationToken token) =>
        Results.Ok(await repairs.AsNoTracking().OrderByDescending(repair => repair.CreatedUtc).ThenBy(repair => repair.Id)
            .Take(50).Select(repair => new { repair.Id, repair.Status, repair.CreatedUtc, repair.UpdatedUtc }).ToListAsync(token));

    private static async Task<IResult> GetCustomerAsync(Guid id, ClaimsPrincipal user,
        AccountsDbContext database, CancellationToken token)
    {
        var repair = await Owned(database, user).SingleOrDefaultAsync(repair => repair.Id == id, token);
        return repair is null ? Results.NotFound() : Results.Ok(View(repair));
    }

    private static async Task<IResult> GetAdminAsync(Guid id, AccountsDbContext database,
        UserManager<CustomerAccount> users, CancellationToken token)
    {
        var repair = await database.Repairs.AsNoTracking().SingleOrDefaultAsync(repair => repair.Id == id, token);
        if (repair is null)
        {
            return Results.NotFound();
        }

        var customer = await users.FindByIdAsync(repair.CustomerId);
        var number = RegistrationProfile.NormalizePhone(customer?.PhoneNumber);
        var message = $"Salam, KomputerServis-dən yazırıq. {repair.Id:D} nömrəli servis müraciətinizlə bağlı sizinlə əlaqə saxlayırıq.";

        return Results.Ok(new
        {
            repair.Id, repair.DeviceId, repair.Problem, repair.Status, repair.CreatedUtc, repair.UpdatedUtc,
            Device = DeviceDetails.FromSnapshot(repair.DeviceSnapshot),
            CustomerName = customer is null ? null : $"{customer.FirstName} {customer.LastName}",
            CustomerPhone = number,
            Messages = repair.Messages(),
            repair.AiSummary, repair.HandedOffUtc,
            WhatsAppDraft = message,
            WhatsAppUrl = number is null ? null : $"https://wa.me/{number[1..]}?text={Uri.EscapeDataString(message)}"
        });
    }

    private static async Task<IResult> UpdateStatusAsync(Guid id, StatusInput input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (!CustomerDeviceEndpoints.CanWrite(request)
            || input.Status is not ("in-review" or "in-progress" or "resolved" or "cancelled"))
        {
            return Results.BadRequest();
        }

        var repair = await database.Repairs.AsNoTracking().SingleOrDefaultAsync(repair => repair.Id == id, token);
        if (repair is null)
        {
            return Results.NotFound();
        }

        if (repair.Status == input.Status)
        {
            return Results.NoContent();
        }

        if ((repair.Status, input.Status) is not (("submitted", "in-review" or "cancelled")
            or ("in-review", "in-progress" or "cancelled") or ("in-progress", "resolved" or "cancelled")))
        {
            return Results.Conflict();
        }

        var updated = await database.Repairs.Where(row => row.Id == id && row.Status == repair.Status)
            .ExecuteUpdateAsync(setters => setters.SetProperty(row => row.Status, input.Status)
                .SetProperty(row => row.UpdatedUtc, DateTime.UtcNow), token);
        return updated == 0 ? Results.Conflict() : Results.NoContent();
    }

    private static async Task<IResult> AddMessageAsync(Guid id, MessageInput input, HttpRequest request,
        ClaimsPrincipal user, AccountsDbContext database, RepairAssistant assistant, CancellationToken token)
    {
        if (!CustomerDeviceEndpoints.CanWrite(request) || !input.AllowAiProcessing
            || !Validator.TryValidateObject(input, new ValidationContext(input), null, true))
        {
            return Results.BadRequest();
        }

        var repair = await Owned(database, user).SingleOrDefaultAsync(row => row.Id == id, token);
        if (repair is null)
        {
            return Results.NotFound();
        }

        var messages = repair.Messages().ToList();
        if (repair.HandedOffUtc is not null || repair.Status != "submitted" || messages.Count >= 20)
        {
            return Results.Conflict();
        }

        messages.Add(new RepairMessage("user", input.Text.Trim(), DateTime.UtcNow));
        var reply = await assistant.RespondAsync(repair, messages, summarize: false, token);
        if (reply is null)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }

        var answer = new RepairMessage("assistant", reply, DateTime.UtcNow);
        messages.Add(answer);
        var transcript = JsonSerializer.Serialize(messages);

        var updated = await PendingConversation(database, repair).ExecuteUpdateAsync(setters => setters
            .SetProperty(row => row.Transcript, transcript)
            .SetProperty(row => row.ConversationVersion, row => row.ConversationVersion + 1)
            .SetProperty(row => row.UpdatedUtc, DateTime.UtcNow), token);
        return updated == 0 ? Results.Conflict() : Results.Ok(answer);
    }

    private static async Task<IResult> HandoffAsync(Guid id, HandoffInput input, HttpRequest request,
        ClaimsPrincipal user, AccountsDbContext database, RepairAssistant assistant, CancellationToken token)
    {
        if (!CustomerDeviceEndpoints.CanWrite(request))
        {
            return Results.BadRequest();
        }

        var repair = await Owned(database, user).SingleOrDefaultAsync(row => row.Id == id, token);
        if (repair is null)
        {
            return Results.NotFound();
        }

        if (repair.HandedOffUtc is not null)
        {
            return Results.NoContent();
        }

        if (repair.Status != "submitted")
        {
            return Results.Conflict();
        }

        var summary = input.AllowAiProcessing
            ? await assistant.RespondAsync(repair, repair.Messages(), summarize: true, token)
            : null;
        var now = DateTime.UtcNow;
        var updated = await PendingConversation(database, repair).ExecuteUpdateAsync(setters => setters
            .SetProperty(row => row.AiSummary, summary)
            .SetProperty(row => row.HandedOffUtc, now)
            .SetProperty(row => row.UpdatedUtc, now), token);
        return updated == 0 ? Results.Conflict() : Results.NoContent();
    }

    private static IQueryable<RepairRequest> PendingConversation(AccountsDbContext database, RepairRequest repair) =>
        database.Repairs.Where(row => row.Id == repair.Id && row.ConversationVersion == repair.ConversationVersion
            && row.HandedOffUtc == null && row.Status == "submitted");

    private static IQueryable<RepairRequest> Owned(AccountsDbContext database, ClaimsPrincipal user) =>
        database.Repairs.AsNoTracking().Where(repair => repair.CustomerId == CustomerDeviceEndpoints.CustomerId(user));

    private static object View(RepairRequest repair) => new
    {
        repair.Id, repair.DeviceId, repair.Problem, repair.Status, repair.CreatedUtc, repair.UpdatedUtc,
        Device = DeviceDetails.FromSnapshot(repair.DeviceSnapshot), Messages = repair.Messages(), repair.HandedOffUtc
    };
}
