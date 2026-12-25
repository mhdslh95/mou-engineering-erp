# Receipt form reset

After a successful receipt the quantity fields close and notes
clear, so stale remaining quantities cannot be submitted twice.
Cancelling a receipt also closes open fields; numbers are always
refetched from the server on open. On refusal (e.g. 409) fields
stay open with the user's quantities and the server message.
