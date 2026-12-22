using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Backend.Migrations
{
    /// <inheritdoc />
    public partial class AddTentativeGeofencing : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "DistanceFromVenueMeters",
                table: "DailyCheckIns",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsOutOfBounds",
                table: "DailyCheckIns",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "MatchedSlotId",
                table: "DailyCheckIns",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TriggerType",
                table: "DailyCheckIns",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "MANUAL");

            migrationBuilder.CreateTable(
                name: "ProgramTentativeSlots",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ProgramId = table.Column<Guid>(type: "uuid", nullable: false),
                    SlotDate = table.Column<DateOnly>(type: "date", nullable: false),
                    StartTime = table.Column<TimeOnly>(type: "time without time zone", nullable: false),
                    EndTime = table.Column<TimeOnly>(type: "time without time zone", nullable: false),
                    ActivityTitle = table.Column<string>(type: "text", nullable: false),
                    VenueName = table.Column<string>(type: "text", nullable: false),
                    Latitude = table.Column<double>(type: "double precision", nullable: true),
                    Longitude = table.Column<double>(type: "double precision", nullable: true),
                    RadiusMeters = table.Column<int>(type: "integer", nullable: false, defaultValue: 1000),
                    IsConfirmed = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    DisplayOrder = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProgramTentativeSlots", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ProgramTentativeSlots_MobilityPrograms_ProgramId",
                        column: x => x.ProgramId,
                        principalTable: "MobilityPrograms",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DailyCheckIns_MatchedSlotId",
                table: "DailyCheckIns",
                column: "MatchedSlotId");

            migrationBuilder.CreateIndex(
                name: "IX_ProgramTentativeSlots_ProgramId_SlotDate_StartTime",
                table: "ProgramTentativeSlots",
                columns: new[] { "ProgramId", "SlotDate", "StartTime" });

            migrationBuilder.AddForeignKey(
                name: "FK_DailyCheckIns_ProgramTentativeSlots_MatchedSlotId",
                table: "DailyCheckIns",
                column: "MatchedSlotId",
                principalTable: "ProgramTentativeSlots",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DailyCheckIns_ProgramTentativeSlots_MatchedSlotId",
                table: "DailyCheckIns");

            migrationBuilder.DropTable(
                name: "ProgramTentativeSlots");

            migrationBuilder.DropIndex(
                name: "IX_DailyCheckIns_MatchedSlotId",
                table: "DailyCheckIns");

            migrationBuilder.DropColumn(
                name: "DistanceFromVenueMeters",
                table: "DailyCheckIns");

            migrationBuilder.DropColumn(
                name: "IsOutOfBounds",
                table: "DailyCheckIns");

            migrationBuilder.DropColumn(
                name: "MatchedSlotId",
                table: "DailyCheckIns");

            migrationBuilder.DropColumn(
                name: "TriggerType",
                table: "DailyCheckIns");
        }
    }
}
