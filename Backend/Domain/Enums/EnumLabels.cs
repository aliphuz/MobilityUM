namespace Domain.Enums;

/// <summary>Wording for enum values that appear in emails and messages.</summary>
public static class EnumLabels
{
    public static string ToLabel(this ApplicationStatus status) => status switch
    {
        ApplicationStatus.Pending_AcademicAdvisor => "Pending advisor review",
        ApplicationStatus.Pending_TDHEP => "Pending TDHEP review",
        _ => status.ToString()
    };

    public static string ToLabel(this HonorariumClaimStatus status) => status switch
    {
        HonorariumClaimStatus.NotSubmitted => "Not submitted",
        HonorariumClaimStatus.PendingBendahariApproval => "Pending Bendahari approval",
        HonorariumClaimStatus.Succeeded => "Disbursed",
        _ => status.ToString()
    };
}
