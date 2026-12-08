package rooms

import (
	"fmt"

	"go.laravel.com/inertia"
	"go.laravel.com/urls"
	"go.laravel.com/web"

	"app/events"
	"app/models"
)

func Store(r *web.Request) *web.Response {
	_, token, err := models.CreateRoom(r)
	if err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("rooms.show", "token", token)
}

func Show(r *web.Request) *web.Response {
	token := r.PathValue("token")

	room, err := models.FindRoomByHostToken(r, token)
	if err != nil {
		return web.Fail(err)
	}

	r.Session().Put(sessionKey(room.ID), true)

	joinURL, err := urls.Route(r, "participants.create", "code", room.JoinCode)
	if err != nil {
		return web.Fail(err)
	}
	nextURL, err := urls.Route(r, "questions.store", "token", token)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Host/Lobby", QuestionProps(room, inertia.Props{
		"joinCode":  room.JoinCode,
		"joinUrl":   joinURL,
		"nextUrl":   nextURL,
		"nicknames": inertia.Lazy(room.Nicknames).Live(events.ParticipantJoined{RoomID: room.ID}),
	}))
}

// Hosting reports whether this device opened the host link of the room with the given ID, for the room's
// broadcast channel. The session only lets the device listen: whatever the host changes is authorized by
// the host link itself.
func Hosting(r *web.Request, roomID int64) bool {
	hosting, _ := r.Session().Value[bool](sessionKey(roomID))

	return hosting
}

func sessionKey(roomID int64) string {
	return fmt.Sprintf("hosts.%d", roomID)
}
