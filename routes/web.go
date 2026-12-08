package routes

import (
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/buzzes"
	"app/handlers/home"
	"app/handlers/joincodes"
	"app/handlers/participants"
	"app/handlers/questions"
	"app/handlers/rooms"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", home.Show).Name("home")
	route.Post("/rooms", rooms.Store).Name("rooms.store")
	route.Get("/host/{token}", rooms.Show).Name("rooms.show")
	route.Post("/host/{token}/questions", questions.Store).Name("questions.store")

	route.Post("/join", joincodes.Store).Name("joincodes.store")
	route.Get("/join/{code}", participants.Create).Name("participants.create")
	route.Post("/join/{code}", participants.Store).Name("participants.store")
	route.Get("/play/{code}", participants.Show).Name("participants.show")
	route.Post("/play/{code}/buzzes", buzzes.Store).Name("buzzes.store")

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
