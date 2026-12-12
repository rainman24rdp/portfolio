import secrets
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from agent import Inbox, LIMIT, handle


class AgentTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.inbox = Inbox(Path(temp.name) / 'test.db', secrets.token_bytes(32))
        self.api = Mock()
        self.identity = dict(chat=dict(id=17, type='private'), message_id=4)
        self.sender = {'from': {'id': 17}}

    def message(self, **fields):
        msg = dict(self.identity, **self.sender, date=int(time.time()))
        handle({'message': {**msg, **fields}}, self.api, 17, self.inbox)

    def select(self, action, owner=17):
        cb = {'id': 'click', 'data': action, 'message': self.identity, 'from': {'id': owner}}
        handle({'callback_query': cb}, self.api, 17, self.inbox)

    def test_owner_only_and_ordered_approval(self):
        self.message(chat={'id': 17, 'type': 'group'}, voice={'file_id': 'private'})
        self.message(**{'from': {'id': 9}}, voice={'file_id': 'private'})
        self.api.download.assert_not_called()
        self.api.call.assert_not_called()
        self.message(text='A secret photo idea')
        button = self.api.call.call_args.kwargs['reply_markup']['inline_keyboard'][0][0]
        self.assertFalse(self.inbox.ready())
        self.select(button['callback_data'], 9)
        self.assertFalse(self.inbox.ready())
        self.select(button['callback_data'])
        self.select(button['callback_data'])
        self.message(text='A secret photo idea')
        rows = self.inbox.ready()
        self.assertEqual(len(rows), 1)
        self.assertNotIn(b'A secret photo idea', self.inbox.path.read_bytes())
        self.inbox.ack(rows)
        self.assertFalse(self.inbox.ready())

    def test_discard_and_expiry(self):
        self.message(text='draft')
        buttons = self.api.call.call_args.kwargs['reply_markup']['inline_keyboard'][0]
        self.select(buttons[1]['callback_data'])
        self.select(buttons[0]['callback_data'])
        self.assertFalse(self.inbox.ready())
        self.message(message_id=5, text='older')
        with patch('agent.time.time', return_value=time.time() + 86401):
            self.inbox.expire()
        self.select(self.api.call.call_args.kwargs['reply_markup']['inline_keyboard'][0][0]['callback_data'])
        self.assertFalse(self.inbox.ready())

    def test_limit_and_document(self):
        self.message(document=dict(file_id='x', file_size=LIMIT+1))
        self.api.download.assert_not_called()
        self.api.download.return_value = b'Notebook meeting agenda'
        self.message(document=dict(file_id='x', mime_type='text/plain'))
        self.assertIn('Notebook meeting agenda', self.api.call.call_args.kwargs['text'])

    def test_voice(self):
        self.api.download.return_value = b'audio'
        with patch('agent.transcribe', return_value='remember the trip'):
            self.message(voice=dict(file_id='x'))
        self.assertIn('remember the trip', self.api.call.call_args.kwargs['text'])


if __name__ == '__main__':
    unittest.main()
