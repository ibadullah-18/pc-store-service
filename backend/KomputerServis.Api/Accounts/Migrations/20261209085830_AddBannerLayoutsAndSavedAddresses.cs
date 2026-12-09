using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace KomputerServis.Api.Accounts.Migrations
{
    /// <inheritdoc />
    public partial class AddBannerLayoutsAndSavedAddresses : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ButtonLabel",
                table: "StoreBanners",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ButtonLinkUrl",
                table: "StoreBanners",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "FocalX",
                table: "StoreBanners",
                type: "INTEGER",
                nullable: false,
                defaultValue: 50);

            migrationBuilder.AddColumn<int>(
                name: "FocalY",
                table: "StoreBanners",
                type: "INTEGER",
                nullable: false,
                defaultValue: 50);

            migrationBuilder.AddColumn<int>(
                name: "Height",
                table: "StoreBanners",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImageFit",
                table: "StoreBanners",
                type: "TEXT",
                nullable: false,
                defaultValue: "cover");

            migrationBuilder.AddColumn<Guid>(
                name: "PromotionId",
                table: "StoreBanners",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Width",
                table: "StoreBanners",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "SavedAddresses",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    CustomerId = table.Column<string>(type: "TEXT", nullable: false),
                    Label = table.Column<string>(type: "TEXT", nullable: false),
                    Address = table.Column<string>(type: "TEXT", nullable: false),
                    Metro = table.Column<string>(type: "TEXT", nullable: true),
                    Note = table.Column<string>(type: "TEXT", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SavedAddresses", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SavedAddresses_AspNetUsers_CustomerId",
                        column: x => x.CustomerId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_StoreBanners_PromotionId",
                table: "StoreBanners",
                column: "PromotionId");

            migrationBuilder.CreateIndex(
                name: "IX_SavedAddresses_CustomerId",
                table: "SavedAddresses",
                column: "CustomerId");

            migrationBuilder.AddForeignKey(
                name: "FK_StoreBanners_Promotions_PromotionId",
                table: "StoreBanners",
                column: "PromotionId",
                principalTable: "Promotions",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_StoreBanners_Promotions_PromotionId",
                table: "StoreBanners");

            migrationBuilder.DropTable(
                name: "SavedAddresses");

            migrationBuilder.DropIndex(
                name: "IX_StoreBanners_PromotionId",
                table: "StoreBanners");

            migrationBuilder.DropColumn(
                name: "ButtonLabel",
                table: "StoreBanners");

            migrationBuilder.DropColumn(
                name: "ButtonLinkUrl",
                table: "StoreBanners");

            migrationBuilder.DropColumn(
                name: "FocalX",
                table: "StoreBanners");

            migrationBuilder.DropColumn(
                name: "FocalY",
                table: "StoreBanners");

            migrationBuilder.DropColumn(
                name: "Height",
                table: "StoreBanners");

            migrationBuilder.DropColumn(
                name: "ImageFit",
                table: "StoreBanners");

            migrationBuilder.DropColumn(
                name: "PromotionId",
                table: "StoreBanners");

            migrationBuilder.DropColumn(
                name: "Width",
                table: "StoreBanners");
        }
    }
}
