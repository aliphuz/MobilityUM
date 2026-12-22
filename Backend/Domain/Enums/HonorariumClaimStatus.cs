namespace Domain.Enums;

public enum HonorariumClaimStatus
{
    NotSubmitted,
    Submitted,
    Approved,
    PendingBendahariApproval, // TDHEP forwarded to Bendahari UM
    Succeeded,                // Funds disbursed
    Rejected                  // Rejected, requires student to re-upload
}
