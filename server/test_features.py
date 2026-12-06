"""Feature contracts on disposable SQLite copies and a local temporary HTTP server."""
import contextlib
import http.client
import json
from pathlib import Path
import sqlite3
import tarfile
import tempfile
import threading
import unittest

import app


def change(kind='agenda', key='a', updated=100, deleted=None, **payload):
    return {'kind': kind, 'id': key, 'payload': payload, 'updated_at': updated, 'deleted_at': deleted}


def agenda(**extra):
    return {'owner': 'agus', 'title': 'Consulta privada', 'start_date': '2026-12-06',
            'end_date': '2026-12-06', 'start_time': '09:00', 'end_time': '10:00',
            'private': True, **extra}


class FeatureTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.store = app.Store(self.root / 'data', self.root / 'uploads', self.root / 'backups')

    def tearDown(self):
        self.temp.cleanup()

    def test_json_import_preserves_new_entities_and_deduplicates(self):
        document = {'app': 'nosotros-web', 'version': 1, 'images': {},
                    'state': {'agenda': [{'id': 'imported-agenda', **agenda()}],
                              'marca_privada': {'2026-12-06': {'emoji': '▫️'}}}}
        self.assertEqual(self.store.import_backup(document)['imported'], 2)
        rows = self.store.sync(actor='agus')['changes']
        self.assertEqual({row['kind'] for row in rows}, {'agenda', 'marca_privada'})
        self.assertEqual(next(row for row in rows if row['kind'] == 'agenda')['payload']['title'], 'Consulta privada')
        self.assertTrue(self.store.import_backup(document)['duplicate'])

    def test_agenda_owner_enforced_even_stale_delete_and_atomic_batch(self):
        self.store.sync(0, [change(**agenda())], actor='agus')
        for update in (1, 200):
            for deleted in (None, 200):
                with self.subTest(update=update, deleted=deleted):
                    with self.assertRaises(app.APIError) as caught:
                        self.store.sync(0, [change(kind='events', key='must-rollback', title='test'),
                                            change(updated=update, deleted=deleted, **agenda(owner='amor'))], actor='amor')
                    self.assertEqual(caught.exception.status, 403)
                    self.assertEqual(len(self.store.sync()['changes']), 1)
                    self.assertEqual(self.store.sync()['cursor'], 1)
        with self.assertRaises(app.APIError) as caught:
            self.store.sync(0, [change(key='spoof', **agenda(owner='amor'))], actor='agus')
        self.assertEqual(caught.exception.status, 403)
        with self.assertRaises(app.APIError):
            self.store.sync(0, [change(updated=200, **agenda(owner='amor'))], actor='agus')
        self.store.sync(0, [change(key='self', **agenda(owner='amor'))], actor='amor')
        self.store.sync(0, [change(updated=300, deleted=300)], actor='agus')
        self.assertEqual(next(r for r in self.store.sync()['changes'] if r['id'] == 'self')['payload']['owner'], 'amor')
        self.assertIsNotNone(next(r for r in self.store.sync()['changes'] if r['id'] == 'a')['deleted_at'])
        # Trusted internal import can intentionally restore both owners.
        self.store.sync(0, [change(key='trusted', **agenda(owner='amor'))])

    def test_agenda_validation_and_private_projection(self):
        for invalid in ({'start_date': '2026-02-30'}, {'start_date': '2026-1-01'},
                        {'end_date': '2026-12-05'}, {'start_time': '24:00'},
                        {'end_time': '08:59'}, {'private': 'true'}, {'owner': 'other'},
                        {'title': 123}):
            with self.subTest(invalid=invalid), self.assertRaises(app.APIError):
                self.store.sync(0, [change(**agenda(**invalid))])
        self.assertEqual(self.store.sync()['cursor'], 0)
        self.store.sync(0, [change(**agenda(secret='No revelar', description='Privado'))], actor='agus')
        own = self.store.sync(actor='agus')['changes'][0]['payload']
        self.assertEqual(own['title'], 'Consulta privada')
        other = self.store.sync(actor='amor')['changes'][0]['payload']
        self.assertEqual(other, {**{k: agenda()[k] for k in ('owner', 'start_date', 'end_date', 'start_time', 'end_time', 'private')}, 'title': 'Ocupado/a'})
        self.assertNotIn('Consulta privada', json.dumps(other))
        self.store.sync(0, [change(updated=200, **agenda(private=False))], actor='agus')
        self.assertEqual(self.store.sync(actor='amor')['changes'][0]['payload']['title'], 'Consulta privada')
        self.store.sync(0, [change(key='all-day', **agenda(start_time='', end_time=''))], actor='agus')
        self.store.sync(0, [change(key='overnight', **agenda(end_date='2026-12-07', end_time='08:00'))], actor='agus')

    def test_generic_marks_validation_roundtrip_and_backup(self):
        for key, payload in (('2026-02-30', {'emoji': '·'}), ('20261206', {'emoji': '·'}),
                             ('2026-12-06', {'emoji': 'x' * 17}),
                             ('2026-12-06', {'emoji': 1}),
                             ('2026-12-06', {'emoji': '·', 'secret': 'detail'})):
            with self.subTest(key=key, payload=payload), self.assertRaises(app.APIError):
                self.store.sync(0, [change(kind='marca_privada', key=key, **payload)], actor='agus')
        mark = change(kind='marca_privada', key='2026-12-06', emoji='·')
        self.assertEqual(self.store.sync(0, [mark], actor='agus')['changes'], [mark])
        self.assertEqual(self.store.sync(actor='amor')['changes'], [mark])
        self.store.sync(0, [change(**agenda())], actor='agus')
        with tarfile.open(self.store.backup()) as archive:
            snapshot = self.root / 'backup.sqlite3'
            snapshot.write_bytes(archive.extractfile('data/nosotros.sqlite3').read())
        with contextlib.closing(sqlite3.connect(snapshot)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM agenda_personal').fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM marca_privada').fetchone()[0], 1)
        self.store.sync(0, [change(kind='marca_privada', key='2026-12-06', updated=200, deleted=200)], actor='amor')
        self.assertEqual(next(r for r in self.store.sync()['changes'] if r['kind'] == 'marca_privada')['deleted_at'], 200)

    def test_media_payload_preserves_original_fields_and_shared_ratings(self):
        media = {'type': 'serie', 'platform': 'Netflix', 'suggestedBy': 'agus', 'status': 'watching',
                 'ratings': {'agus': 5, 'amor': None}, 'comments': 'test', 'season': 1, 'episode': 1,
                 'posterURL': 'https://example.test/poster.jpg', 'posterPhotoId': None}
        for category in ('tiktok', 'juego', 'pregunta', 'actividad', 'visitar', 'comer', 'serie', 'pelicula'):
            item = change(kind='ideas', key=category, id=category, title='title', category=category, url='', done=False,
                          media={**media, 'type': category if category in ('serie', 'pelicula') else 'serie'})
            self.store.sync(0, [item], actor='agus')
            returned = next(r for r in self.store.sync(actor='amor')['changes'] if r['id'] == category)
            self.assertEqual(returned, item)
        edited = change(kind='ideas', key='serie', updated=200, title='title', category='serie',
                        media={**media, 'ratings': {'agus': 5, 'amor': 4}})
        self.store.sync(0, [edited], actor='amor')
        self.assertEqual(next(r for r in self.store.sync(actor='agus')['changes'] if r['id'] == 'serie'), edited)

    def test_additive_migration_copied_legacy_database_preserves_every_row(self):
        legacy = self.root / 'legacy.sqlite3'
        with self.store.connection() as db:
            db.execute('BEGIN IMMEDIATE')
            for i, table in enumerate(('activities', 'list_items', 'photos', 'collages', 'days', 'notes', 'settings'), 1):
                db.execute('INSERT INTO sequence(seq) VALUES (?)', (i,))
                db.execute(f'INSERT INTO {table} VALUES (?,?,?,?,?)',
                           ('legacy', '{"original":true}', 123, 124 if i == 2 else None, i))
            db.commit()
            with contextlib.closing(sqlite3.connect(legacy)) as copy:
                db.backup(copy)
        copied_data = self.root / 'copied-data'
        copied_data.mkdir()
        with contextlib.closing(sqlite3.connect(legacy)) as source:
            for table in ('agenda_personal', 'marca_privada'):
                source.execute(f'DROP TABLE IF EXISTS {table}')
            source.execute('PRAGMA user_version=0')
            source.commit()
            with contextlib.closing(sqlite3.connect(copied_data / 'nosotros.sqlite3')) as target:
                source.backup(target)
        migrated = app.Store(copied_data, self.root / 'copy-uploads', self.root / 'copy-backups')
        with migrated.connection() as db, self.store.connection() as original:
            self.assertGreaterEqual(db.execute('PRAGMA user_version').fetchone()[0], 1)
            for table in ('activities', 'list_items', 'photos', 'collages', 'days', 'notes', 'settings'):
                self.assertEqual(tuple(db.execute(f'SELECT * FROM {table}').fetchone()),
                                 tuple(original.execute(f'SELECT * FROM {table}').fetchone()))
            for table in ('agenda_personal', 'marca_privada'):
                self.assertEqual(db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0], 0)
        app.Store(copied_data, self.root / 'copy-uploads', self.root / 'copy-backups')


class AuthFeatureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        root = Path(cls.temp.name)
        cls.server = app.create_server(port=0, data=root / 'data', uploads=root / 'uploads', backups=root / 'backups', root=root)
        for username in ('agus', 'amor'):
            cls.server.store.create_user(username, 'synthetic-password-only')
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()
        cls.temp.cleanup()

    def request(self, method, path, payload=None, cookie=None, extra=None):
        headers = {'Origin': f'http://127.0.0.1:{self.port}', 'X-Nosotros-App': '1'}
        if cookie:
            headers['Cookie'] = cookie
        body = None
        if payload is not None:
            body = json.dumps(payload)
            headers['Content-Type'] = 'application/json'
        headers.update(extra or {})
        with contextlib.closing(http.client.HTTPConnection('127.0.0.1', self.port, timeout=5)) as connection:
            connection.request(method, path, body, headers)
            response = connection.getresponse()
            return response.status, dict(response.getheaders()), response.read()

    def login(self, username, extra=None):
        status, headers, body = self.request('POST', '/api/login', {'username': username, 'password': 'synthetic-password-only'}, extra=extra)
        self.assertEqual(status, 200, body)
        return headers['Set-Cookie'].split(';')[0], headers, json.loads(body)

    def test_auth_gate_session_login_logout_and_transport_cookie(self):
        self.assertEqual(self.request('GET', '/api/health')[0], 200)
        for path in ('/api', '/api/', '/api/session', '/api/sync', '/api/unknown', '/uploads', '/uploads/missing'):
            with self.subTest(path=path):
                self.assertEqual(self.request('GET', path)[0], 401)
        self.assertEqual(self.request('POST', '/api/sync', {'since': 0, 'changes': []})[0], 401)
        self.assertEqual(self.request('POST', '/api/login', {'username': 'agus', 'password': 'wrong'})[0], 401)
        for username, display in (('agus', 'Agus'), ('amor', 'Agos')):
            cookie, headers, body = self.login(username)
            self.assertNotIn('; Secure', headers['Set-Cookie'])
            for flag in ('HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=7776000'):
                self.assertIn(flag, headers['Set-Cookie'])
            self.assertEqual(json.loads(self.request('GET', '/api/session', cookie=cookie)[2]), {'username': username, 'displayName': display})
            self.assertEqual(self.request('POST', '/api/logout', cookie=cookie)[0], 200)
            self.assertEqual(self.request('GET', '/api/session', cookie=cookie)[0], 401)
        _, headers, _ = self.login('agus', extra={'X-Forwarded-Proto': 'https'})
        self.assertIn('; Secure', headers['Set-Cookie'])
        self.assertEqual(self.request('POST', '/api/login', {'username': 'agus', 'password': 'synthetic-password-only'}, extra={'Origin': 'https://attacker.test'})[0], 403)

    def test_http_actor_projection_and_atomic_403(self):
        agus, _, _ = self.login('agus')
        amor, _, _ = self.login('amor')
        created = self.request('POST', '/api/sync', {'since': 0, 'changes': [change(key='http-private', **agenda())]}, cookie=agus)
        self.assertEqual(created[0], 200, created[2])
        for method, path, payload in (('GET', '/api/sync', None), ('POST', '/api/sync', {'since': 0, 'changes': []})):
            response = self.request(method, path, payload, cookie=amor)
            self.assertEqual(response[0], 200, response[2])
            private = next(r for r in json.loads(response[2])['changes'] if r['id'] == 'http-private')
            self.assertEqual(private['payload']['title'], 'Ocupado/a')
            self.assertNotIn(b'Consulta privada', response[2])
        result = self.request('POST', '/api/sync', {'since': 0, 'changes': [change(kind='events', key='http-rollback', title='no'), change(key='http-private', updated=1, **agenda(owner='amor'))]}, cookie=amor)
        self.assertEqual(result[0], 403, result[2])
        self.assertNotIn('http-rollback', json.dumps(self.server.store.sync()))


if __name__ == '__main__':
    unittest.main()
