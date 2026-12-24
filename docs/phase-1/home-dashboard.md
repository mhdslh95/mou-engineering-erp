# Home dashboard

After sign-in, a «الرئيسية / Home» section appears before the existing
sections: greeting with the signed-in email and the selected legal entity,
count cards computed from data the app already loads (active projects,
approvals awaiting the user, my open tasks, unread notifications, draft or
submitted purchase requests, documents), the last five audit events, and
shortcut cards that scroll to the matching section. No new endpoint was
needed; a section that fails to load (for example no finance permission)
shows its own error without blocking the rest. Empty activity has a clear
Arabic/English empty state.

Decision for Mo: whether the greeting should use a display name from the
user profile instead of the email once profiles are linked to accounts.
