package routes

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/head"
	"go.laravel.com/middleware"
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
	route.Get("/", home.Show).Name("home").WithHead(head.Head{Title: "参加コードで入る"})
	route.Post("/rooms", rooms.Store).Middleware(middleware.ThrottlePerMinute(6).WithBucket("rooms.store")).Name("rooms.store")
	route.Get("/host/{token}", rooms.Show).Name("rooms.show").WithHead(head.Head{Title: "司会者の部屋"})
	route.Post("/host/{token}/questions", questions.Store).Name("questions.store")

	route.Post("/join", joincodes.Store).Middleware(
		middleware.ThrottlePerMinute(600).WithBucket("joincodes.store.ip"), perDevice("joincodes.store"),
	).Name("joincodes.store")
	route.Get("/join/{code}", participants.Create).Name("participants.create").WithHead(head.Head{Title: "ニックネームで参加"})
	route.Post("/join/{code}", participants.Store).Middleware(
		middleware.ThrottlePerMinute(600).WithBucket("participants.store.ip"), perDevice("participants.store"),
	).Name("participants.store")
	route.Get("/play/{code}", participants.Show).Name("participants.show").WithHead(head.Head{Title: "参加者の早押し"})
	route.Post("/play/{code}/buzzes", buzzes.Store).Name("buzzes.store")

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}

func perDevice(bucket string) web.Middleware {
	return web.MiddlewareFunc(func(r *web.Request, next web.Next) *web.Response {
		key := sha256.Sum256([]byte(r.Session().ID()))
		return middleware.ThrottlePerMinute(12).WithBucket(bucket).WithKey(hex.EncodeToString(key[:])).Handle(r, next)
	})
}
