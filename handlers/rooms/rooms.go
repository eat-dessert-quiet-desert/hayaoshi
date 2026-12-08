package rooms

import (
	"go.laravel.com/inertia"
	"go.laravel.com/urls"
	"go.laravel.com/web"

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
	room, err := models.FindRoomByHostToken(r, r.PathValue("token"))
	if err != nil {
		return web.Fail(err)
	}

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

	return inertia.Render("Host/Lobby", inertia.Props{
		"joinCode":   room.JoinCode,
		"joinUrl":    urls.To(r, room.JoinPath()),
		"nicknames":  nicknames,
		"questionNo": state.QuestionNo,
		"winner":     winner,
	})
}
