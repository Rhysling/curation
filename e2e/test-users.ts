/** Users seeded into the throwaway e2e database. Test-only credentials. */
export const testUsers = {
	admin: { email: 'admin@test.local', fullName: 'Test Admin', pw: 'admin-pw-123', isAdmin: true, isDisabled: false },
	user: { email: 'user@test.local', fullName: 'Test User', pw: 'user-pw-123', isAdmin: false, isDisabled: false },
	disabled: { email: 'off@test.local', fullName: 'Off User', pw: 'off-pw-123', isAdmin: false, isDisabled: true }
};
