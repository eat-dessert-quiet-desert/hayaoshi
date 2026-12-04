package routes

import (
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/home"
	"app/handlers/rooms"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", home.Show).Name("home")
	route.Post("/rooms", rooms.Store).Name("rooms.store")
	route.Get("/host/{token}", rooms.Show).Name("rooms.show")

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
