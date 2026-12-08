package routes

import (
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/participants"
	"app/handlers/rooms"
)

func Channels(channel *routing.Channels) {
	channel.PrivateRequest("rooms.{room}", listensToRoom)
}

// listensToRoom lets a device hear a room only if it joined the room or opened its host link. Knowing the
// channel's name, or the join link without joining, is not enough.
func listensToRoom(r *web.Request) (bool, error) {
	roomID, err := r.PathInt("room")
	if err != nil {
		return false, err
	}

	if rooms.Hosting(r, roomID) {
		return true, nil
	}

	return participants.InRoom(r, roomID)
}
