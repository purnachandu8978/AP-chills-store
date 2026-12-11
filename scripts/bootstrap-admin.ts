import 'dotenv/config';
import {
  assignInitialAdminClaimByEmail,
  getAuthorizedBootstrapEmail,
  getFirebaseProjectId,
} from '../server/firebaseAdmin.ts';

async function main() {
  const projectId = getFirebaseProjectId();
  const authorizedEmail = getAuthorizedBootstrapEmail();

  if (!authorizedEmail) {
    console.error(
      'ERROR: ADMIN_BOOTSTRAP_EMAIL environment variable is not set.\n' +
        'Set ADMIN_BOOTSTRAP_EMAIL="purnac2004@gmail.com" in your environment before running this script.'
    );
    process.exit(1);
  }

  console.log(`Target Firebase project : ${projectId}`);
  console.log(`Authorized admin email  : ${authorizedEmail}`);
  console.log('Checking Firebase Auth account and assigning { "admin": true } custom claim...');

  try {
    const result = await assignInitialAdminClaimByEmail(authorizedEmail);
    console.log('');
    console.log(
      result.alreadyAdmin
        ? 'VERIFIED: Account already has the { "admin": true } custom claim.'
        : 'SUCCESS: Custom claim { "admin": true } assigned and verified.'
    );
    console.log(`UID           : ${result.uid}`);
    console.log(`Email         : ${result.email}`);
    console.log(`Custom Claims : ${JSON.stringify(result.customClaims)}`);
    console.log('');
    console.log(
      'Next step: Sign in as this email in /admin-portal and click "Refresh Admin Token" (or sign out and back in) so the browser fetches the updated ID token.'
    );
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || (err instanceof Error ? err.message : String(err));
    console.error('\nAdmin bootstrap failed:', code);

    if (code === 'auth/user-not-found') {
      console.error(
        `No Firebase Auth account exists yet for ${authorizedEmail} in project "${projectId}".\n` +
          'Sign in once with Google on the website as that account so Firebase creates the user, then re-run this script.'
      );
    } else if (code === 'EMAIL_NOT_VERIFIED') {
      console.error('The target Firebase Auth account email is not verified. Verify the email before granting admin access.');
    } else if (
      String(code).includes('PERMISSION_DENIED') ||
      String(code).includes('insufficient-permission') ||
      String(code).includes('auth/internal-error') ||
      String(code).includes('credential')
    ) {
      console.error(
        'Insufficient IAM permissions or missing Application Default Credentials.\n' +
          '- Locally: run `gcloud auth application-default login` with an account that has `roles/firebaseauth.admin` on ' +
          `"${projectId}".\n` +
          '- In AI Studio preview: grant `roles/firebaseauth.admin` on ' +
          `"${projectId}" to the preview service account in Google Cloud IAM.`
      );
    }
    process.exit(1);
  }
}

void main();
