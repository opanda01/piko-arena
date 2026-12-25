package com.pikoarena.game;

import android.content.MutableContextWrapper;
import android.os.CancellationSignal;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException;
import androidx.credentials.exceptions.GetCredentialUnsupportedException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/**
 * Opens the account chooser of the phone and hands the ID token of the chosen Google account to the
 * game. The server checks that token itself, so no browser, deep link or secret is needed.
 * The other side is src/services/googleSignIn.ts.
 */
@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {

    /** Needs the "web" client ID of the Google Cloud project and the SHA-256 of a nonce. */
    @PluginMethod
    public void signIn(PluginCall call) {
        String clientId = call.getString("clientId");
        String nonce = call.getString("nonce");
        if (clientId == null || nonce == null) {
            call.reject("clientId and nonce are required", "failed");
            return;
        }

        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build())
            .build();

        CredentialManager.create(getContext()).getCredentialAsync(
            new MutableContextWrapper(getActivity()),
            request,
            new CancellationSignal(),
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse response) {
                    resolveWithToken(call, response.getCredential());
                }

                @Override
                public void onError(@NonNull GetCredentialException error) {
                    call.reject(error.getType() + ": " + error.getMessage(), reasonFor(error));
                }
            }
        );
    }

    /** After this, the phone asks again which account to use. */
    @PluginMethod
    public void signOut(PluginCall call) {
        CredentialManager.create(getContext()).clearCredentialStateAsync(
            new ClearCredentialStateRequest(),
            new CancellationSignal(),
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<Void, ClearCredentialException>() {
                @Override
                public void onResult(Void result) {
                    call.resolve();
                }

                @Override
                public void onError(@NonNull ClearCredentialException error) {
                    call.reject(error.getType() + ": " + error.getMessage(), "failed");
                }
            }
        );
    }

    private static void resolveWithToken(PluginCall call, Credential credential) {
        if (
            !(credential instanceof CustomCredential) ||
            !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())
        ) {
            call.reject("Unexpected credential: " + credential.getType(), "failed");
            return;
        }
        try {
            String idToken = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
            call.resolve(new JSObject().put("idToken", idToken));
        } catch (Exception error) {
            call.reject("Unreadable credential: " + error.getMessage(), "failed");
        }
    }

    /** The game has its own words for each of these, see "auth.problem_*" in its texts. */
    private static String reasonFor(GetCredentialException error) {
        if (error instanceof GetCredentialCancellationException) return "cancelled";
        if (error instanceof NoCredentialException) return "no_account";
        if (
            error instanceof GetCredentialProviderConfigurationException ||
            error instanceof GetCredentialUnsupportedException
        ) {
            return "no_play_services";
        }
        return "failed";
    }
}
