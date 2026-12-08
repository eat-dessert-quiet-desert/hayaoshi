package participants

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"go.laravel.com/config"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/urls"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/events"
	"app/handlers/rooms"
	"app/models"
)

const (
	nicknameRequired = "名前を入れてください"
	nicknameTooLong  = ":max文字まで"
	nicknameTaken    = "この名前は使われています"
)

func Create(r *web.Request) *web.Response {
	room, _, joined, err := Current(r)
	if err != nil {
		return web.Fail(err)
	}
	if joined {
		return web.RedirectRoute("participants.show", "code", room.JoinCode)
	}

	joinURL, err := urls.Route(r, "participants.store", "code", room.JoinCode)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Participant/Join", inertia.Props{
		"joinUrl":           joinURL,
		"joinCode":          room.JoinCode,
		"nicknameMaxLength": models.NicknameMaxLength,
	})
}

func Store(r *web.Request) *web.Response {
	room, _, joined, err := Current(r)
	if err != nil {
		return web.Fail(err)
	}
	if joined {
		return web.RedirectRoute("participants.show", "code", room.JoinCode)
	}

	var form struct {
		Nickname string `json:"nickname"`
	}
	err = r.ValidateInto(&form,
		rule.Field(&form.Nickname,
			rule.Bail,
			rule.Required.Message(nicknameRequired),
			rule.Max(models.NicknameMaxLength).Message(nicknameTooLong),
		),
	)
	if err != nil {
		return web.Fail(err)
	}

	participant, created, err := models.JoinRoom(r, room, form.Nickname, admissionKey(r, room.ID))
	if errors.Is(err, models.ErrNicknameTaken) {
		return web.Invalid("nickname", nicknameTaken)
	}
	if err != nil {
		return web.Fail(err)
	}

	r.Session().Put(sessionKey(room.ID), participant.ID)
	if created {
		events.Announce(r, events.ParticipantJoined{RoomID: room.ID, Nickname: participant.Nickname})
	}

	return web.RedirectRoute("participants.show", "code", room.JoinCode)
}

func Show(r *web.Request) *web.Response {
	room, participant, joined, err := Current(r)
	if err != nil {
		return web.Fail(err)
	}
	if !joined {
		return web.RedirectRoute("participants.create", "code", room.JoinCode)
	}

	buzzURL, err := urls.Route(r, "buzzes.store", "code", room.JoinCode)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Participant/Lobby", rooms.QuestionProps(room, inertia.Props{
		"nickname": participant.Nickname,
		"buzzUrl":  buzzURL,
	}))
}

// Current returns the room named in the URL and the participant this device joined it as.
// A session that points at a missing participant counts as not joined, so the device can enter a nickname again...
func Current(r *web.Request) (models.Room, models.Participant, bool, error) {
	room, err := models.FindRoomByJoinCode(r, r.PathValue("code"))
	if err != nil {
		return models.Room{}, models.Participant{}, false, err
	}

	id, ok := r.Session().Value[int64](sessionKey(room.ID))
	if !ok {
		return room, models.Participant{}, false, nil
	}

	participant, err := models.FindParticipantInRoom(r, room, id)
	if db.IsNotFound(err) {
		return room, models.Participant{}, false, nil
	}
	if err != nil {
		return models.Room{}, models.Participant{}, false, err
	}

	return room, participant, true, nil
}

// InRoom reports whether this device joined the room with the given ID, for the room's broadcast channel.
func InRoom(r *web.Request, roomID int64) (bool, error) {
	id, ok := r.Session().Value[int64](sessionKey(roomID))
	if !ok {
		return false, nil
	}

	return model.Query[models.Participant]().WhereEq("room_id", roomID).WhereEq("id", id).Exists(r)
}

func sessionKey(roomID int64) string {
	return fmt.Sprintf("participants.%d", roomID)
}

// The session ID may survive an expired payload. Its CSRF token also identifies the current session lifetime.
func admissionKey(r *web.Request, roomID int64) string {
	mac := hmac.New(sha256.New, []byte(config.From(r).App.Key))
	fmt.Fprintf(mac, "admission:%d:%s:%s", roomID, r.Session().ID(), r.Session().Token())
	return hex.EncodeToString(mac.Sum(nil))
}
