package participants

import (
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
	"app/services/buzz"
)

const (
	nicknameRequired = "ニックネームを入れてください"
	nicknameTooLong  = "ニックネームが長すぎます"
	nicknameTaken    = "そのニックネームは使われています"
)

func Create(r *web.Request) *web.Response {
	room, _, joined, err := Current(r)
	if err != nil {
		return web.Fail(err)
	}
	if joined {
		return web.RedirectRoute("participants.show", "code", room.JoinCode)
	}

	return inertia.Render("Participant/Join", inertia.Props{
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
			model.Unique[models.Participant]().Where("room_id", room.ID).Message(nicknameTaken),
		),
	)
	if err != nil {
		return web.Fail(err)
	}

	participant, err := models.JoinRoom(r, room, form.Nickname)
	if errors.Is(err, models.ErrNicknameTaken) {
		return web.Invalid("nickname", nicknameTaken)
	}
	if err != nil {
		return web.Fail(err)
	}

	r.Session().Put(sessionKey(room), participant.ID)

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

	state, err := buzz.Current(r, room.ID)
	if err != nil {
		return web.Fail(err)
	}

	props := inertia.Props{
		"nickname":   participant.Nickname,
		"buzzUrl":    room.BuzzPath(),
		"questionNo": state.QuestionNo,
		"winner":     nil,
		"won":        false,
	}
	if state.Winner != nil {
		props["winner"] = state.Winner.Nickname
		props["won"] = state.Winner.ID == participant.ID
	}

	return inertia.Render("Participant/Lobby", props)
}

// Current returns the room named in the URL and the participant this device joined it as.
// A session that points at a missing participant counts as not joined, so the device can enter a nickname again...
func Current(r *web.Request) (models.Room, models.Participant, bool, error) {
	room, err := models.FindRoomByJoinCode(r, r.PathValue("code"))
	if err != nil {
		return models.Room{}, models.Participant{}, false, err
	}

	id, ok := r.Session().Value[int64](sessionKey(room))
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

func sessionKey(room models.Room) string {
	return fmt.Sprintf("participants.%d", room.ID)
}
