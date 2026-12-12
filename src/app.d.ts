// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		/** The signed-in user as the app sees it: never includes the password hash. */
		interface SessionUser {
			id: number;
			email: string;
			fullName: string;
			isAdmin: boolean;
		}

		interface Locals {
			user: SessionUser | null;
		}

		interface PageData {
			user: SessionUser | null;
		}
		// interface Error {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
