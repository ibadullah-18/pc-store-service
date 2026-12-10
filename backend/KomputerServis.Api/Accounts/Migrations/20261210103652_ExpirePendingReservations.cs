using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace KomputerServis.Api.Accounts.Migrations
{
    /// <inheritdoc />
    public partial class ExpirePendingReservations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ReservationExpiresUtc",
                table: "Orders",
                type: "TEXT",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Orders_Status_ReservationExpiresUtc",
                table: "Orders",
                columns: new[] { "Status", "ReservationExpiresUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Orders_Status_ReservationExpiresUtc",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "ReservationExpiresUtc",
                table: "Orders");
        }
    }
}
