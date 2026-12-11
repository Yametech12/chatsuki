      // GT-264 placeholder desk page. Plain and functional on purpose:
      // the frontend owner reskins this later. The business identifier
      // comes from the URL path (/desk/<id>, rewritten to this file) or
      // from the ?b=<id> query parameter when the file is opened
      // directly as /desk.html.
      // GT-272: light Chatsuki branding in the header, and the composer
      // stays disabled until the /api/desk info check confirms the
      // business; a 404 shows a clear desk-not-found state.
      (function () {
        var SESSION_USER_CAP = 30;
        var pathMatch = window.location.pathname.match(/\/desk\/([^/?#]+)/);
        var business = pathMatch
          ? decodeURIComponent(pathMatch[1])
          : new URLSearchParams(window.location.search).get('b') || '';

        var nameEl = document.getElementById('business-name');
        var subEl = document.getElementById('business-sub');
        var listEl = document.getElementById('messages');
        var formEl = document.getElementById('chat-form');
        var inputEl = document.getElementById('chat-input');
        var sendEl = document.getElementById('chat-send');
        var bookingFormEl = document.getElementById('booking-form');
        var bookingNameEl = document.getElementById('booking-name');
        var bookingContactEl = document.getElementById('booking-contact');
        var bookingServiceEl = document.getElementById('booking-service');
        var bookingPreferredEl = document.getElementById('booking-preferred');
        var bookingPartySizeEl = document.getElementById('booking-party-size');
        var bookingNotesEl = document.getElementById('booking-notes');
        var bookingSubmitEl = document.getElementById('booking-submit');
        var bookingStatusEl = document.getElementById('booking-status');

        var history = [];
        var userCount = 0;
        var ready = false;

        // GT-289 (P2I2): one loading note while the info check below
        // runs, replaced by the success, not-found, or failure
        // handling when it settles. The composer stays disabled
        // until ready, exactly as before.
        var loadingNote = addMessage('note', 'Loading this desk...');

        function addMessage(role, text) {
          var div = document.createElement('div');
          div.className = 'msg ' + role;
          div.textContent = text;
          listEl.appendChild(div);
          window.scrollTo(0, document.body.scrollHeight);
          return div;
        }

        function setEnabled(on) {
          inputEl.disabled = !on;
          sendEl.disabled = !on;
        }

        function setBookingEnabled(on) {
          bookingNameEl.disabled = !on;
          bookingContactEl.disabled = !on;
          bookingServiceEl.disabled = !on;
          bookingPreferredEl.disabled = !on;
          bookingPartySizeEl.disabled = !on;
          bookingNotesEl.disabled = !on;
          bookingSubmitEl.disabled = !on;
        }

        if (!business) {
          loadingNote.remove();
          nameEl.textContent = 'Desk not available';
          subEl.textContent = 'This link is missing its business reference.';
          addMessage('note', 'Please use the full link the business shared with you.');
          setEnabled(false);
          return;
        }

        // GT-272: the input and Send button start disabled in the
        // markup and are only enabled once this info check confirms
        // the business exists. A 404 gets its own clear not-found
        // state instead of an enabled-looking dead desk.
        fetch('/api/desk?business=' + encodeURIComponent(business))
          .then(function (res) {
            if (res.status === 404) {
              loadingNote.remove();
              nameEl.textContent = 'This desk could not be found';
              subEl.textContent = 'The business for this link could not be found.';
              addMessage('note', 'Please check the link, or message the business on their Facebook Page.');
              setEnabled(false);
              return null;
            }
            if (!res.ok) throw new Error('desk check failed');
            return res.json();
          })
          .then(function (data) {
            if (!data) return;
            loadingNote.remove();
            var name = data && data.name ? data.name : 'Front desk';
            nameEl.textContent = name;
            document.title = name + ' front desk · Chatsuki';
            addMessage(
              'model',
              'Hello, this is the front desk of ' + name + '. Ask me about prices, services, or bookings.'
            );
            ready = true;
            setEnabled(true);
            setBookingEnabled(true);
            inputEl.focus();
          })
          .catch(function () {
            loadingNote.remove();
            nameEl.textContent = 'Desk not available';
            subEl.textContent = 'We could not reach this business desk.';
            addMessage('note', 'Please check the link, or message the business on their Facebook Page.');
            setEnabled(false);
          });

        formEl.addEventListener('submit', function (event) {
          event.preventDefault();
          if (!ready) return;
          var text = inputEl.value.trim().slice(0, 500);
          if (!text) return;
          inputEl.value = '';
          userCount += 1;
          history.push({ role: 'user', text: text });
          addMessage('user', text);
          // GT-302: the cap check matches the server (api/desk.ts
          // rejects only above the cap), so the 30th message is sent
          // and answered; the limit note appears on the 31st.
          if (userCount > SESSION_USER_CAP) {
            addMessage('note', 'This chat session has reached its limit. Refresh the page to start a new conversation.');
            setEnabled(false);
            return;
          }
          setEnabled(false);
          var pending = addMessage('model', '...');
          fetch('/api/desk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ business: business, messages: history, lang: 'en' }),
          })
            .then(function (res) {
              return res.json().then(function (data) {
                return { ok: res.ok, data: data };
              });
            })
            .then(function (result) {
              /* GT-335 F-24: the desk answers an upstream failure
                 with 200 and a friendly reply, the same contract as
                 /api/chat, so the server reply is shown whenever one
                 arrives and recorded in history like any other
                 answer. The generic line below is only for a reply
                 that never arrives (network failure, 503). */
              var reply =
                result.data && result.data.reply
                  ? result.data.reply
                  : 'Sorry, I cannot answer right now. Please try again in a moment.';
              pending.textContent = reply;
              if (result.data && result.data.reply) {
                history.push({ role: 'model', text: reply });
              }
            })
            .catch(function () {
              pending.textContent = 'Sorry, I cannot answer right now. Please try again in a moment.';
            })
            .finally(function () {
              setEnabled(true);
              inputEl.focus();
            });
        });

        // GT-291: the booking form posts the booking action to the
        // same endpoint with the business id parsed above. Success
        // copy thanks the visitor and says the business confirms the
        // time; it never promises the slot. Error copy stays generic.
        bookingFormEl.addEventListener('submit', function (event) {
          event.preventDefault();
          if (!ready) return;
          var booking = {
            name: bookingNameEl.value.trim(),
            contact: bookingContactEl.value.trim(),
            service: bookingServiceEl.value.trim(),
            preferred: bookingPreferredEl.value.trim(),
            notes: bookingNotesEl.value.trim(),
          };
          // GT-292: party size is optional. A filled value is sent
          // as a number (the server accepts only an integer from 1
          // to 200); an empty field is omitted entirely.
          var partySizeText = bookingPartySizeEl.value.trim();
          if (partySizeText) {
            var partySizeValue = Number(partySizeText);
            if (
              !Number.isInteger(partySizeValue) ||
              partySizeValue < 1 ||
              partySizeValue > 200
            ) {
              bookingStatusEl.textContent =
                'Party size or quantity must be a whole number from 1 to 200, or left empty.';
              return;
            }
            booking.partySize = partySizeValue;
          }
          if (!booking.name || !booking.contact || !booking.service || !booking.preferred) {
            bookingStatusEl.textContent =
              'Please fill in your name, your contact, the service, and your preferred date and time.';
            return;
          }
          setBookingEnabled(false);
          bookingStatusEl.textContent = 'Sending your booking request...';
          fetch('/api/desk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ business: business, action: 'booking', booking: booking }),
          })
            .then(function (res) {
              return res
                .json()
                .catch(function () {
                  return null;
                })
                .then(function (data) {
                  return { ok: res.ok, data: data };
                });
            })
            .then(function (result) {
              if (result.ok && result.data && result.data.ok) {
                bookingFormEl.reset();
                bookingStatusEl.textContent =
                  'Thank you. Your booking request is recorded, and the business will confirm the time with you.';
              } else {
                bookingStatusEl.textContent =
                  'Sorry, we could not record your booking request just now. Please try again, or message the business on their Facebook Page.';
              }
            })
            .catch(function () {
              bookingStatusEl.textContent =
                'Sorry, we could not record your booking request just now. Please try again, or message the business on their Facebook Page.';
            })
            .finally(function () {
              setBookingEnabled(true);
            });
        });
      })();
