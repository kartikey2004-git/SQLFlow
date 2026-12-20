import json
import os
import sys
import time

import psycopg2
from psycopg2.extras import RealDictCursor

request_path, output_path = sys.argv[1:3]

with open(request_path, encoding="utf-8") as stream:
    request = json.load(stream)

connection = psycopg2.connect(
    host="127.0.0.1",
    dbname=os.environ.get("SQLFLOW_PG_DB", "workspace"),
    user="student",
    password=os.environ["SQLFLOW_PG_PASSWORD"],
    connect_timeout=5,
)
connection.autocommit = True

started = time.monotonic()
statements = []
aborted = False

try:
    for index, sql in enumerate(request["statements"]):
        t0 = time.monotonic()
        item = {
            "index": index,
            "command": "",
            "rowCount": None,
            "columns": [],
            "rows": [],
            "truncated": False,
            "durationMs": 0,
        }

        try:
            with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SET statement_timeout = '10s'")
                cursor.execute("SET lock_timeout = '3s'")
                cursor.execute("SET idle_in_transaction_session_timeout = '15s'")
                cursor.execute("SET work_mem = '8MB'")
                cursor.execute(sql)

                item["command"] = cursor.statusmessage.split(" ")[0]

                if cursor.description:
                    item["columns"] = [column.name for column in cursor.description]
                    used = 0

                    while True:
                        batch = cursor.fetchmany(50)

                        if not batch:
                            break

                        for row in batch:
                            encoded = json.dumps(dict(row), default=str)

                            if len(item["rows"]) >= 1000 or used + len(encoded.encode()) > 1000000:
                                item["truncated"] = True
                                break

                            item["rows"].append(dict(row))
                            used += len(encoded.encode())

                        if item["truncated"]:
                            break

                    item["rowCount"] = (
                        None if item["truncated"] or cursor.rowcount < 0 else cursor.rowcount
                    )
                else:
                    item["rowCount"] = None if cursor.rowcount < 0 else cursor.rowcount
        except psycopg2.Error as error:
            item["error"] = {"message": error.pgerror or str(error), "code": error.pgcode}
            aborted = True

        item["durationMs"] = round((time.monotonic() - t0) * 1000)
        statements.append(item)

        if aborted:
            break
finally:
    connection.close()

result = {
    "statements": statements,
    "executionTime": round((time.monotonic() - started) * 1000),
    "aborted": aborted,
}

with open(output_path, "w", encoding="utf-8") as stream:
    json.dump(result, stream, default=str)
