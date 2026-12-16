const mongoose = require('mongoose');
const { Schema } = mongoose;
const {
  ROOM_DEFAULTS,
  ROLES,
  ROOMMATE_STATUS,
  ROOMMATE_POST_TYPES,
  LIFESTYLE_ENUMS
} = require('../configs/system.config');

const roommatePostSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    authorRole: {
      type: String,
      enum: [ROLES.CUSTOMER, ROLES.LANDLORD, ROLES.ADMIN],
      default: ROLES.CUSTOMER
    },
    postType: {
      type: String,
      enum: Object.values(ROOMMATE_POST_TYPES),
      default: ROOMMATE_POST_TYPES.HAVE_ROOM
    },
    // Liên kết tới phòng đã có trên hệ thống TroNest (nếu có)
    linkedRoomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
      default: null
    },
    // Thông tin phòng trọ cần ghép
    province: {
      type: String,
      default: ROOM_DEFAULTS.province
    },
    district: {
      type: String,
      default: ''
    },
    ward: {
      type: String,
      default: ''
    },
    address: {
      type: String,
      required: true,
      trim: true
    },
    location: {
      type: new Schema(
        {
          type: {
            type: String,
            enum: ['Point'],
            default: 'Point'
          },
          coordinates: {
            type: [Number]
          }
        },
        { _id: false }
      ),
      default: undefined
    },
    thumbnail: {
      type: String,
      default: ROOM_DEFAULTS.thumbnail
    },
    images: {
      type: [String],
      default: ROOM_DEFAULTS.images
    },
    area: {
      type: Number,
      default: 20
    },
    totalCapacity: {
      type: Number,
      default: 2
    },
    neededSlots: {
      type: Number,
      default: 1
    },
    rentPerPerson: {
      type: Number,
      required: true,
      default: 0
    },
    depositPerPerson: {
      type: Number,
      default: 0
    },
    electricityPrice: {
      type: String,
      default: ROOM_DEFAULTS.electricityPrice
    },
    waterPrice: {
      type: String,
      default: ROOM_DEFAULTS.waterPrice
    },
    servicePrice: {
      type: String,
      default: ROOM_DEFAULTS.servicePrice
    },
    amenities: {
      type: [String],
      default: []
    },
    roomDescription: {
      type: String,
      default: ''
    },
    moveInDate: {
      type: String,
      default: 'Ở ngay'
    },
    // Thông tin người tìm ghép
    posterInfo: {
      gender: {
        type: String,
        enum: LIFESTYLE_ENUMS.GENDER,
        default: 'other'
      },
      birthYear: {
        type: Number,
        default: null
      },
      occupation: {
        type: String,
        enum: LIFESTYLE_ENUMS.OCCUPATION,
        default: 'student'
      },
      workplaceOrSchool: {
        type: String,
        trim: true,
        default: ''
      },
      hometown: {
        type: String,
        trim: true,
        default: ''
      },
      bio: {
        type: String,
        trim: true,
        default: ''
      }
    },
    // Thói quen ăn ở, giờ giấc sinh hoạt & tiêu chí tìm bạn ghép
    lifestyle: {
      preferredGender: {
        type: String,
        enum: LIFESTYLE_ENUMS.PREFERRED_GENDER,
        default: 'any'
      },
      preferredOccupation: {
        type: String,
        enum: LIFESTYLE_ENUMS.PREFERRED_OCCUPATION,
        default: 'any'
      },
      sleepSchedule: {
        type: String,
        enum: LIFESTYLE_ENUMS.SLEEP_SCHEDULE,
        default: 'flexible'
      },
      curfewNote: {
        type: String,
        trim: true,
        default: 'Giờ giấc tự do'
      },
      cookingHabit: {
        type: String,
        enum: LIFESTYLE_ENUMS.COOKING_HABIT,
        default: 'cook_separately'
      },
      smoking: {
        type: String,
        enum: LIFESTYLE_ENUMS.SMOKING,
        default: 'no'
      },
      drinking: {
        type: String,
        enum: LIFESTYLE_ENUMS.DRINKING,
        default: 'occasionally'
      },
      pets: {
        type: String,
        enum: LIFESTYLE_ENUMS.PETS,
        default: 'no'
      },
      cleanliness: {
        type: String,
        enum: LIFESTYLE_ENUMS.CLEANLINESS,
        default: 'very_clean'
      },
      guestPolicy: {
        type: String,
        enum: LIFESTYLE_ENUMS.GUEST_POLICY,
        default: 'ask_first'
      },
      noiseLevel: {
        type: String,
        enum: LIFESTYLE_ENUMS.NOISE_LEVEL,
        default: 'quiet'
      },
      extraNotes: {
        type: String,
        trim: true,
        default: ''
      }
    },
    // Tuỳ chọn ẩn SĐT để chỉ nhận tin nhắn qua web
    showPhonePublicly: {
      type: Boolean,
      default: true
    },
    status: {
      type: String,
      enum: Object.values(ROOMMATE_STATUS),
      default: ROOMMATE_STATUS.PENDING
    },
    rejectReason: {
      type: String,
      default: ''
    },
    views: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

roommatePostSchema.pre('save', function () {
  if (
    this.location &&
    (!Array.isArray(this.location.coordinates) ||
      this.location.coordinates.length < 2 ||
      this.location.coordinates.some((coord) => typeof coord !== 'number' || isNaN(coord)))
  ) {
    this.location = undefined;
  }
});

roommatePostSchema.index({ title: 'text', address: 'text', district: 'text', ward: 'text' });
roommatePostSchema.index({ status: 1, updatedAt: -1 });
roommatePostSchema.index({ authorId: 1 });
roommatePostSchema.index({ province: 1, ward: 1 });
roommatePostSchema.index({ location: '2dsphere' }, { sparse: true });

const RoommatePost = mongoose.model('RoommatePost', roommatePostSchema, 'roommate_posts');

module.exports = RoommatePost;
