package rooms

import (
	"fmt"

	"go.laravel.com/inertia"
	"go.laravel.com/urls"
	"go.laravel.com/web"

	"app/events"
	"app/models"
	"app/services/buzz"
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

	nicknames, err := room.Nicknames(r)
	if err != nil {
		return web.Fail(err)
	}

	state, err := buzz.Current(r, room.ID)
	if err != nil {
		return web.Fail(err)
	}

	var winner *string
	if state.Winner != nil {
		winner = &state.Winner.Nickname
	}

	changed := events.QuestionChanged{RoomID: room.ID}

	return inertia.Render("Host/Lobby", inertia.Props{
		"joinCode":   room.JoinCode,
		"joinUrl":    urls.To(r, room.JoinPath()),
		"nextUrl":    models.NextQuestionPath(token),
		"nicknames":  inertia.Live(nicknames, events.ParticipantJoined{RoomID: room.ID}),
		"questionNo": inertia.Live(state.QuestionNo, changed),
		"winner":     inertia.Live(winner, changed),
	})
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
