# Purchase order cancel guard

Cancelling an order is refused (409, all reasons named) while it
has an active goods receipt, recorded payments, or a non-void
supplier invoice. Clean draft/issued orders cancel as before.
Correct unwind order: void invoice → void payments → cancel
receipt → cancel order.
