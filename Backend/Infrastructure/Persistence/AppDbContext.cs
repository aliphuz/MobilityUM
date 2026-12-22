using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<MobilityProgram> MobilityPrograms => Set<MobilityProgram>();
    public DbSet<MobilityApplication> MobilityApplications => Set<MobilityApplication>();
    public DbSet<ApplicationDocument> ApplicationDocuments => Set<ApplicationDocument>();
    public DbSet<ApprovalLog> ApprovalLogs => Set<ApprovalLog>();
    public DbSet<StudentProfile> StudentProfiles => Set<StudentProfile>();
    public DbSet<StudentChecklist> StudentChecklists => Set<StudentChecklist>();
    public DbSet<HonorariumClaim> HonorariumClaims => Set<HonorariumClaim>();
    public DbSet<ProgramGroupReport> ProgramGroupReports => Set<ProgramGroupReport>();
    public DbSet<DailyCheckIn> DailyCheckIns => Set<DailyCheckIn>();
    public DbSet<ProgramTentativeSlot> ProgramTentativeSlots => Set<ProgramTentativeSlot>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Store OcrDataJson as PostgreSQL JSONB
        modelBuilder.Entity<ApplicationDocument>()
            .Property(d => d.OcrDataJson)
            .HasColumnType("jsonb");

        // Store enums as strings (readable in DB)
        modelBuilder.Entity<User>()
            .Property(u => u.Role)
            .HasConversion<string>();

        modelBuilder.Entity<MobilityApplication>()
            .Property(a => a.Status)
            .HasConversion<string>();

        modelBuilder.Entity<MobilityProgram>()
            .Property(p => p.DurationType)
            .HasConversion<string>();

        modelBuilder.Entity<ApprovalLog>()
            .Property(l => l.FromStatus).HasConversion<string>();
        modelBuilder.Entity<ApprovalLog>()
            .Property(l => l.ToStatus).HasConversion<string>();

        modelBuilder.Entity<StudentProfile>()
            .Property(sp => sp.AdvisorStatus)
            .HasConversion<string>();

        modelBuilder.Entity<StudentProfile>()
            .Property(sp => sp.PassportOcrJson)
            .HasColumnType("jsonb");

        modelBuilder.Entity<StudentProfile>()
            .Property(sp => sp.TranscriptOcrJson)
            .HasColumnType("jsonb");

        modelBuilder.Entity<StudentProfile>()
            .HasOne(sp => sp.Student)
            .WithOne(u => u.Profile)
            .HasForeignKey<StudentProfile>(sp => sp.StudentId);

        // Post-approval entities configuration
        modelBuilder.Entity<StudentChecklist>()
            .Property(c => c.AssignedRole)
            .HasConversion<string>();

        modelBuilder.Entity<HonorariumClaim>()
            .Property(h => h.Status)
            .HasConversion<string>();

        modelBuilder.Entity<StudentChecklist>()
            .HasOne(c => c.Application)
            .WithOne(a => a.Checklist)
            .HasForeignKey<StudentChecklist>(c => c.ApplicationId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<HonorariumClaim>()
            .HasOne(h => h.Application)
            .WithOne(a => a.HonorariumClaim)
            .HasForeignKey<HonorariumClaim>(h => h.ApplicationId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<HonorariumClaim>()
            .HasOne(h => h.ReviewedByActor)
            .WithMany()
            .HasForeignKey(h => h.ReviewedByActorId)
            .OnDelete(DeleteBehavior.SetNull);

        // Daily Check-Ins
        modelBuilder.Entity<DailyCheckIn>()
            .HasOne(d => d.Application)
            .WithMany(a => a.DailyCheckIns)
            .HasForeignKey(d => d.ApplicationId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<DailyCheckIn>()
            .Property(d => d.IsOutOfBounds)
            .HasDefaultValue(false);

        modelBuilder.Entity<DailyCheckIn>()
            .Property(d => d.TriggerType)
            .HasMaxLength(32)
            .HasDefaultValue("MANUAL");

        modelBuilder.Entity<DailyCheckIn>()
            .HasOne(d => d.MatchedSlot)
            .WithMany()
            .HasForeignKey(d => d.MatchedSlotId)
            .OnDelete(DeleteBehavior.SetNull);

        // Program Tentative Slots
        modelBuilder.Entity<ProgramTentativeSlot>()
            .HasOne(s => s.Program)
            .WithMany(p => p.TentativeSlots)
            .HasForeignKey(s => s.ProgramId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<ProgramTentativeSlot>()
            .Property(s => s.RadiusMeters)
            .HasDefaultValue(1000);

        modelBuilder.Entity<ProgramTentativeSlot>()
            .Property(s => s.IsConfirmed)
            .HasDefaultValue(false);

        modelBuilder.Entity<ProgramTentativeSlot>()
            .HasIndex(s => new { s.ProgramId, s.SlotDate, s.StartTime });

        // Program Group Reports
        modelBuilder.Entity<ProgramGroupReport>()
            .HasOne(r => r.Program)
            .WithMany(p => p.GroupReports)
            .HasForeignKey(r => r.ProgramId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<ProgramGroupReport>()
            .HasOne(r => r.UploadedByStudent)
            .WithMany()
            .HasForeignKey(r => r.UploadedByStudentId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
