let ws;
let username;
let room;
let members = [];
let userColors = {};

const colorPalette = [
    "#e6194b","#3cb44b","#ffe119","#4363d8","#f58231",
    "#911eb4","#46f0f0","#f032e6","#bcf60c","#fabebe",
    "#008080","#e6beff","#9a6324","#fffac8","#800000"
];

// Join chat
document.getElementById('joinBtn').onclick = () => {
    username = document.getElementById('username').value.trim();
    room = document.getElementById('room').value.trim();
    if(!username || !room) return alert("Enter username and room.");

    ws = new WebSocket("ws://localhost:2024");

    ws.onopen = () => {
        ws.send(JSON.stringify({action:"join", username, room}));
        document.getElementById('login').style.display='none';
        document.getElementById('chat-container').style.display='flex';
        document.getElementById('currentRoom').innerText = room;
    };

    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        const messagesDiv = document.getElementById('messages');

        if(data.type === 'history_with_members'){
            data.messages.forEach(msg => addMessageFromHistory(msg));
            data.members.forEach(member => addMember(member));
            updateRoomsList(data.rooms.filter(r => r !== room));
        }
        else if(data.type === 'room_update'){
            updateRoomsList(data.rooms);
        }
        else if(data.type==='system'){
            messagesDiv.appendChild(createMessageElement(data.message,'system'));
            if(data.message.includes('joined')) addMember(extractUserName(data.message));
            if(data.message.includes('left')) removeMember(extractUserName(data.message));
        }
        else if(data.type==='message'){
            const type = data.username===username?'self':'other';
            messagesDiv.appendChild(createMessageElement(data.text,type,data.username));
        }

        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    };

    ws.onclose = () => alert("Disconnected from server.");
};

// Send message
document.getElementById('sendBtn').onclick = sendMessage;
document.getElementById('msgInput').addEventListener("keypress", e=>{
    if(e.key==='Enter') sendMessage();
});

// Logout
document.getElementById('logoutBtn').onclick = () => {
    if(ws && ws.readyState===WebSocket.OPEN){
        ws.send(JSON.stringify({action:"leave"}));
        ws.close();
    }
    location.reload();
};

// Functions
function sendMessage(){
    const input = document.getElementById('msgInput');
    const text = input.value.trim();
    if(!text || !ws || ws.readyState!==WebSocket.OPEN) return;
    ws.send(JSON.stringify({action:"message", text}));
    input.value='';
}

function addMember(name){
    if(!members.includes(name)) members.push(name);
    if(!userColors[name]) userColors[name]=colorPalette[Math.floor(Math.random()*colorPalette.length)];
    renderMembers();
}

function removeMember(name){
    members = members.filter(u=>u!==name);
    renderMembers();
}

function renderMembers(){
    const ul = document.getElementById('membersList');
    ul.innerHTML='';
    members.forEach(m=>{ ul.innerHTML += `<li style="color:${userColors[m]}">${m}</li>`; });
}

function extractUserName(message){
    return message.split(' ')[1];
}

function createMessageElement(text,type,user=null){
    const div = document.createElement('div');
    div.classList.add('message');
    if(type==='self') div.classList.add('self');
    else if(type==='other') div.classList.add('other');
    else div.classList.add('system');

    if(type==='self' || type==='other'){
        const nameSpan = document.createElement('span');
        nameSpan.className = 'username';
        nameSpan.innerText = user;
        nameSpan.style.color = userColors[user];
        div.appendChild(nameSpan);
    }

    const textDiv = document.createElement('div');
    textDiv.innerText = text;
    div.appendChild(textDiv);
    return div;
}

function addMessageFromHistory(msg){
    const div = document.createElement('div');
    div.classList.add('message','system');
    div.innerText = msg;
    document.getElementById('messages').appendChild(div);
}

function updateRoomsList(roomsArray){
    const ul = document.getElementById('roomList');
    ul.innerHTML = '';
    if(!roomsArray || roomsArray.length === 0) return; // empty if no rooms
    roomsArray.forEach(r => { ul.innerHTML += `<li>${r}</li>`; });
}
