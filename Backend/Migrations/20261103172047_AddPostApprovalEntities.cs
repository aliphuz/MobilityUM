using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Backend.Migrations
{
    /// <inheritdoc />
    public partial class AddPostApprovalEntities : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "HonorariumClaims",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ApplicationId = table.Column<Guid>(type: "uuid", nullable: false),
                    ConsolidatedPdfBlobUrl = table.Column<string>(type: "text", nullable: true),
                    Status = table.Column<string>(type: "text", nullable: false),
                    ReviewRemark = table.Column<string>(type: "text", nullable: true),
                    SubmittedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    ReviewedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    ReviewedByActorId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HonorariumClaims", x => x.Id);
                    table.ForeignKey(
                        name: "FK_HonorariumClaims_MobilityApplications_ApplicationId",
                        column: x => x.ApplicationId,
                        principalTable: "MobilityApplications",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_HonorariumClaims_Users_ReviewedByActorId",
                        column: x => x.ReviewedByActorId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "StudentChecklists",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ApplicationId = table.Column<Guid>(type: "uuid", nullable: false),
                    TShirtSize = table.Column<string>(type: "text", nullable: true),
                    AssignedRole = table.Column<string>(type: "text", nullable: false),
                    SignedLouBlobUrl = table.Column<string>(type: "text", nullable: true),
                    OutboundFlightTicketBlobUrl = table.Column<string>(type: "text", nullable: true),
                    ReturnFlightTicketBlobUrl = table.Column<string>(type: "text", nullable: true),
                    InsuranceDocumentBlobUrl = table.Column<string>(type: "text", nullable: true),
                    UmGlobeFormBlobUrl = table.Column<string>(type: "text", nullable: true),
                    IsCompleted = table.Column<bool>(type: "boolean", nullable: false),
                    CompletedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StudentChecklists", x => x.Id);
                    table.ForeignKey(
                        name: "FK_StudentChecklists_MobilityApplications_ApplicationId",
                        column: x => x.ApplicationId,
                        principalTable: "MobilityApplications",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_HonorariumClaims_ApplicationId",
                table: "HonorariumClaims",
                column: "ApplicationId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_HonorariumClaims_ReviewedByActorId",
                table: "HonorariumClaims",
                column: "ReviewedByActorId");

            migrationBuilder.CreateIndex(
                name: "IX_StudentChecklists_ApplicationId",
                table: "StudentChecklists",
                column: "ApplicationId",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "HonorariumClaims");

            migrationBuilder.DropTable(
                name: "StudentChecklists");
        }
    }
}
