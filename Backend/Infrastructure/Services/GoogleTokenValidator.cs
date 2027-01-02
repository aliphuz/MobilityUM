using Application.Interfaces;
using Google.Apis.Auth;

namespace Infrastructure.Services;

public class GoogleTokenValidator : IGoogleTokenValidator
{
    public Task<GoogleJsonWebSignature.Payload> ValidateAsync(string credential, string clientId)
    {
        var settings = new GoogleJsonWebSignature.ValidationSettings
        {
            Audience = new[] { clientId }
            // Do not set HostedDomain here so valid non-UM Google accounts can be rejected with 403 explicitly.
        };

        return GoogleJsonWebSignature.ValidateAsync(credential, settings);
    }
}
