package home

import (
	"go.laravel.com/inertia"
	"go.laravel.com/urls"
	"go.laravel.com/web"
)

func Show(r *web.Request) *web.Response {
	joinCodeURL, err := urls.Route(r, "joincodes.store")
	if err != nil {
		return web.Fail(err)
	}
	createRoomURL, err := urls.Route(r, "rooms.store")
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Home", inertia.Props{
		"joinCodeUrl":   joinCodeURL,
		"createRoomUrl": createRoomURL,
	})
}
