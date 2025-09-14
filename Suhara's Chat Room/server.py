import asyncio
import websockets
import json
import os

clients = {}  # ws -> {"username":..., "room":...}
rooms = {}    # room_name -> set(ws)
active_usernames = set()
LOG_FOLDER = "logs"

if not os.path.exists(LOG_FOLDER):
    os.makedirs(LOG_FOLDER)

async def send(ws, message):
    await ws.send(json.dumps(message))

def append_room_log(room, msg): 
    path = os.path.join(LOG_FOLDER, f"{room}.txt")
    with open(path, "a") as f:
        f.write(msg + "\n")

def read_last_n(room, n=5):
    path = os.path.join(LOG_FOLDER, f"{room}.txt")
    if not os.path.exists(path):
        return []
    with open(path, "r") as f:
        lines = f.readlines()
    return [line.strip() for line in lines[-n:]]

async def broadcast(room, message, exclude_ws=None):
    for client_ws in rooms.get(room, []):
        if client_ws != exclude_ws:
            await send(client_ws, message)

async def broadcast_room_update():
    room_list = list(rooms.keys())
    for client_ws in clients.keys():
        current_room = clients[client_ws]["room"]
        other_rooms = [r for r in room_list if r != current_room]
        await send(client_ws, {"type":"room_update","rooms":other_rooms})

async def handle_join(ws, payload):
    username = payload.get("username")
    room = payload.get("room")

    if not username or not room:
        await send(ws, {"type":"error","message":"username and room required"})
        return False
    if username in active_usernames:
        await send(ws, {"type":"error","message":"username already in use"})
        return False

    clients[ws] = {"username": username, "room": room}
    active_usernames.add(username)
    rooms.setdefault(room, set()).add(ws)

    # last 5 messages
    last_messages = read_last_n(room, 5)

    # current members
    current_members = [clients[c]["username"] for c in rooms[room]]

    await send(ws, {
        "type":"history_with_members",
        "messages": last_messages,
        "members": current_members,
        "rooms": list(rooms.keys())
    })

    join_msg = f"[SYSTEM] {username} joined the room"
    append_room_log(room, join_msg)
    await broadcast(room, {"type":"system","message":join_msg}, exclude_ws=ws)

    await broadcast_room_update()
    return True

async def handle_leave(ws):
    if ws not in clients:
        return
    info = clients.pop(ws)
    username = info["username"]
    room = info["room"]
    active_usernames.discard(username)
    rooms[room].discard(ws)
    leave_msg = f"[SYSTEM] {username} left the room"
    append_room_log(room, leave_msg)
    await broadcast(room, {"type":"system","message":leave_msg})
    await broadcast_room_update()

async def handle_message(ws, payload):
    if ws not in clients: return
    text = payload.get("text","")
    info = clients[ws]
    username = info["username"]
    room = info["room"]
    append_room_log(room, f"{username}: {text}")
    await broadcast(room, {"type":"message","username":username,"text":text})

async def handler(ws):
    try:
        async for message in ws:
            payload = json.loads(message)
            action = payload.get("action")
            if action=="join":
                await handle_join(ws, payload)
            elif action=="leave":
                await handle_leave(ws)
            elif action=="message":
                await handle_message(ws, payload)
    except:
        pass
    finally:
        await handle_leave(ws)

async def main():
    async with websockets.serve(handler, "localhost", 2024):
        print("Server running on ws://localhost:2024")
        await asyncio.Future()  # run forever

asyncio.run(main())
