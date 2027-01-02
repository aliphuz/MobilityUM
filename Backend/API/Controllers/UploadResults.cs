using Application.Services;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

internal static class UploadResults
{
    public static IActionResult InvalidFile(this ControllerBase controller, string message) =>
        controller.BadRequest(new { code = "INVALID_FILE", message });

    public static IActionResult DocumentRejected(this ControllerBase controller, DocumentCheckResult result) =>
        result.Status switch
        {
            DocumentCheckStatus.ServiceUnavailable => controller.StatusCode(
                StatusCodes.Status503ServiceUnavailable,
                new { code = "VERIFICATION_UNAVAILABLE", message = result.Message }),
            DocumentCheckStatus.Unreadable => controller.UnprocessableEntity(
                new { code = "DOCUMENT_UNREADABLE", message = result.Message }),
            _ => controller.UnprocessableEntity(
                new { code = "DOCUMENT_MISMATCH", message = result.Message })
        };
}
