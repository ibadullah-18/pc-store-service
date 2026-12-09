using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace KomputerServis.Api.Accounts.Migrations
{
    /// <inheritdoc />
    public partial class AddCatalogBrandsFiltersAndMedia : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "BrandSlug",
                table: "Products",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DetailsJson",
                table: "Products",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "MediaJson",
                table: "Products",
                type: "TEXT",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "Brands",
                columns: table => new
                {
                    Slug = table.Column<string>(type: "TEXT", nullable: false),
                    Name = table.Column<string>(type: "TEXT", nullable: false),
                    Enabled = table.Column<bool>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Brands", x => x.Slug);
                });

            migrationBuilder.CreateTable(
                name: "CatalogFilters",
                columns: table => new
                {
                    Key = table.Column<string>(type: "TEXT", nullable: false),
                    Name = table.Column<string>(type: "TEXT", nullable: false),
                    ValuesJson = table.Column<string>(type: "TEXT", nullable: false),
                    Enabled = table.Column<bool>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CatalogFilters", x => x.Key);
                });

            migrationBuilder.CreateTable(
                name: "ProductFilterValue",
                columns: table => new
                {
                    ProductId = table.Column<Guid>(type: "TEXT", nullable: false),
                    FilterKey = table.Column<string>(type: "TEXT", nullable: false),
                    Value = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductFilterValue", x => new { x.ProductId, x.FilterKey });
                    table.ForeignKey(
                        name: "FK_ProductFilterValue_CatalogFilters_FilterKey",
                        column: x => x.FilterKey,
                        principalTable: "CatalogFilters",
                        principalColumn: "Key",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProductFilterValue_Products_ProductId",
                        column: x => x.ProductId,
                        principalTable: "Products",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Products_BrandSlug",
                table: "Products",
                column: "BrandSlug");

            migrationBuilder.CreateIndex(
                name: "IX_ProductFilterValue_FilterKey_Value",
                table: "ProductFilterValue",
                columns: new[] { "FilterKey", "Value" });

            migrationBuilder.AddForeignKey(
                name: "FK_Products_Brands_BrandSlug",
                table: "Products",
                column: "BrandSlug",
                principalTable: "Brands",
                principalColumn: "Slug",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Products_Brands_BrandSlug",
                table: "Products");

            migrationBuilder.DropTable(
                name: "Brands");

            migrationBuilder.DropTable(
                name: "ProductFilterValue");

            migrationBuilder.DropTable(
                name: "CatalogFilters");

            migrationBuilder.DropIndex(
                name: "IX_Products_BrandSlug",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "BrandSlug",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "DetailsJson",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "MediaJson",
                table: "Products");
        }
    }
}
